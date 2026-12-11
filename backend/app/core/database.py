import os
import sqlite3
import pymysql
import pymysql.cursors
import logging
from contextlib import contextmanager
from typing import Generator, Any
from app.core.config import settings

logger = logging.getLogger("metro_platform.database")

class UniversalCursor:
    """Wraps cursor to provide uniform dictionary row returns and translate ? to %s for MySQL."""
    def __init__(self, cursor: Any, is_mysql: bool = False):
        self._cursor = cursor
        self._is_mysql = is_mysql

    def execute(self, query: str, params=None):
        if self._is_mysql and "?" in query:
            query = query.replace("?", "%s")
        if params is not None:
            return self._cursor.execute(query, params)
        return self._cursor.execute(query)

    def executemany(self, query: str, seq_of_params):
        if self._is_mysql and "?" in query:
            query = query.replace("?", "%s")
        return self._cursor.executemany(query, seq_of_params)

    def fetchone(self):
        return self._cursor.fetchone()

    def fetchall(self):
        return self._cursor.fetchall()

    @property
    def lastrowid(self):
        return self._cursor.lastrowid

    def close(self):
        try:
            self._cursor.close()
        except Exception:
            pass

class UniversalConnection:
    """Wraps connection so that .cursor() always returns UniversalCursor."""
    def __init__(self, raw_conn: Any, is_mysql: bool = False):
        self._conn = raw_conn
        self._is_mysql = is_mysql

    def cursor(self):
        return UniversalCursor(self._conn.cursor(), is_mysql=self._is_mysql)

    def commit(self):
        return self._conn.commit()

    def rollback(self):
        return self._conn.rollback()

    def close(self):
        return self._conn.close()

def _sqlite_dict_factory(cursor: sqlite3.Cursor, row: tuple) -> dict:
    fields = [column[0] for column in cursor.description]
    return {key: value for key, value in zip(fields, row)}

@contextmanager
def get_db_connection():
    if settings.db_driver == "mysql":
        raw_conn = None
        try:
            raw_conn = pymysql.connect(
                host=settings.db_host,
                port=settings.db_port,
                user=settings.db_user,
                password=settings.db_password,
                database=settings.db_name,
                cursorclass=pymysql.cursors.DictCursor,
                autocommit=False
            )
        except Exception as e:
            logger.warning("Could not connect to MySQL (%s), falling back to SQLite", e)

        if raw_conn is not None:
            wrapped_conn = UniversalConnection(raw_conn, is_mysql=True)
            try:
                yield wrapped_conn
                wrapped_conn.commit()
            except Exception:
                wrapped_conn.rollback()
                raise
            finally:
                wrapped_conn.close()
            return

    # SQLite fallback / default
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    db_path = os.path.join(base_dir, "metro_safety.db")
    raw_conn = sqlite3.connect(db_path, check_same_thread=False)
    raw_conn.row_factory = _sqlite_dict_factory
    raw_conn.execute("PRAGMA journal_mode = WAL;")
    raw_conn.execute("PRAGMA synchronous = NORMAL;")
    raw_conn.execute("PRAGMA foreign_keys = ON;")
    raw_conn.execute("PRAGMA busy_timeout = 5000;")
    wrapped_conn = UniversalConnection(raw_conn, is_mysql=False)
    try:
        yield wrapped_conn
        wrapped_conn.commit()
    except Exception:
        wrapped_conn.rollback()
        raise
    finally:
        wrapped_conn.close()

def get_db():
    """FastAPI Dependency yielding a universal dictionary cursor with automatic transaction management."""
    with get_db_connection() as conn:
        cursor = conn.cursor()
        try:
            yield cursor
        finally:
            cursor.close()

def init_db():
    """Initializes schema on startup."""
    if settings.db_driver == "mysql":
        schema_file = "schema_mysql.sql"
    else:
        schema_file = "schema.sql"

    schema_path = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "..", "resources", schema_file)
    )
    if os.path.exists(schema_path):
        logger.info("Initializing schema from %s on driver %s", schema_path, settings.db_driver)
        with open(schema_path, "r", encoding="utf-8") as f:
            ddl_script = f.read()
        with get_db_connection() as conn:
            cur = conn.cursor()
            raw_statements = ddl_script.split(";")
            for stmt in raw_statements:
                # Remove comment-only lines
                cleaned = "\n".join(
                    line for line in stmt.splitlines() if not line.strip().startswith("--")
                ).strip()
                if cleaned:
                    try:
                        cur.execute(cleaned)
                    except Exception as e:
                        logger.warning("Error executing DDL statement: %s (%s)", cleaned[:60], e)

            # Ensure track_id, is_acknowledged, camera_url, is_streaming, area_sq_meters, head_count columns exist on pre-existing tables
            for alter_sql in [
                "ALTER TABLE alerts ADD COLUMN track_id INT NULL",
                "ALTER TABLE alerts ADD COLUMN is_acknowledged INT NOT NULL DEFAULT 0",
                "ALTER TABLE cameras ADD COLUMN camera_url VARCHAR(255) NULL",
                "ALTER TABLE cameras ADD COLUMN is_streaming INT NOT NULL DEFAULT 0",
                "ALTER TABLE zones ADD COLUMN area_sq_meters FLOAT NOT NULL DEFAULT 50.0",
                "ALTER TABLE crowd_density ADD COLUMN head_count INT NOT NULL DEFAULT 0",
                "ALTER TABLE detection_histories ADD COLUMN head_count INT NOT NULL DEFAULT 0",
            ]:
                try:
                    cur.execute(alter_sql)
                    conn.commit()
                except Exception:
                    pass

        logger.info("Schema initialized successfully.")
    else:
        logger.warning("Schema file not found at %s", schema_path)

def clear_all_stream_data():
    """Clears old stream and telemetry records from DB tables as requested."""
    with get_db_connection() as conn:
        cur = conn.cursor()
        for tbl in ["fall_tracks", "crowd_density", "detection_histories", "alerts", "metrics"]:
            try:
                cur.execute(f"DELETE FROM {tbl}")
            except Exception as e:
                logger.debug("Table %s not cleared: %s", tbl, e)
        logger.info("Cleared old stream data from database tables.")

