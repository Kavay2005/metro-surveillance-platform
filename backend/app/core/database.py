import os
import time
import queue
import threading
import sqlite3
import certifi
import pymysql
import pymysql.cursors
import logging
from contextlib import contextmanager
from typing import Generator, Any, Optional, Tuple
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

class MySQLConnectionPool:
    """
    Thread-safe, Raw-SQL MySQL connection pool using queue.LifoQueue + PyMySQL.
    Supports pool_pre_ping (validates connections before checkout) and
    pool_recycle (refreshes connections before serverless MySQL drops idle links).
    """

    def __init__(
        self,
        max_size: int = 10,
        pre_ping: bool = True,
        ping_idle_seconds: int = 30,
        recycle_seconds: int = 280,
        timeout_seconds: int = 10,
    ):
        self.max_size = max(1, max_size)
        self.pre_ping = pre_ping
        self.ping_idle_seconds = max(0, ping_idle_seconds)
        self.recycle_seconds = max(1, recycle_seconds)
        self.timeout_seconds = max(1, timeout_seconds)
        self._pool: queue.LifoQueue[Tuple[Any, float, float]] = queue.LifoQueue(maxsize=self.max_size)
        self._lock = threading.Lock()
        self._active_connections = 0
        self._closed = False

    def _create_connection(self) -> Tuple[Any, float]:
        connect_kwargs: dict[str, Any] = {
            "host": settings.db_host,
            "port": settings.db_port,
            "user": settings.db_user,
            "password": settings.db_password,
            "database": settings.db_name,
            "cursorclass": pymysql.cursors.DictCursor,
            "autocommit": False,
            "charset": "utf8mb4",
            "connect_timeout": 15,
            "read_timeout": 30,
            "write_timeout": 30,
        }
        if settings.db_tls_enabled:
            tls_ca = settings.db_tls_ca.strip() if settings.db_tls_ca else ""
            connect_kwargs["ssl_ca"] = tls_ca if tls_ca else certifi.where()
            connect_kwargs["ssl_verify_cert"] = True
            connect_kwargs["ssl_verify_identity"] = True

        raw_conn = pymysql.connect(**connect_kwargs)
        return raw_conn, time.monotonic()

    @staticmethod
    def _close_quietly(raw_conn: Any) -> None:
        try:
            raw_conn.close()
        except Exception:
            pass

    def _is_expired(self, created_at: float) -> bool:
        return (time.monotonic() - created_at) >= self.recycle_seconds

    def _is_valid(self, raw_conn: Any, created_at: float, last_used_at: float) -> bool:
        if self._is_expired(created_at):
            return False
        if self.pre_ping and (time.monotonic() - last_used_at) >= self.ping_idle_seconds:
            try:
                raw_conn.ping(reconnect=False)
            except Exception:
                return False
        return True

    def _discard_connection(self, raw_conn: Any) -> None:
        self._close_quietly(raw_conn)
        with self._lock:
            self._active_connections = max(0, self._active_connections - 1)

    def _create_or_rollback_count(self) -> Tuple[Any, float]:
        try:
            return self._create_connection()
        except Exception:
            with self._lock:
                self._active_connections = max(0, self._active_connections - 1)
            raise

    def acquire(self) -> Tuple[Any, float]:
        if self._closed:
            raise RuntimeError("MySQLConnectionPool is closed")

        # 1. Try to reuse an existing pooled connection
        while True:
            try:
                raw_conn, created_at, last_used_at = self._pool.get_nowait()
            except queue.Empty:
                break

            if self._is_valid(raw_conn, created_at, last_used_at):
                return raw_conn, created_at

            self._discard_connection(raw_conn)

        # 2. Create a new connection if under max_size
        with self._lock:
            if self._active_connections < self.max_size:
                self._active_connections += 1
                create_new = True
            else:
                create_new = False

        if create_new:
            return self._create_or_rollback_count()

        # 3. Pool is at capacity; wait for a connection to be returned
        raw_conn, created_at, last_used_at = self._pool.get(timeout=self.timeout_seconds)
        if self._is_valid(raw_conn, created_at, last_used_at):
            return raw_conn, created_at

        # Connection returned from wait was expired/dead; replace it safely
        self._close_quietly(raw_conn)
        return self._create_or_rollback_count()

    def release(self, raw_conn: Any, created_at: float, broken: bool = False) -> None:
        if broken or self._closed or self._is_expired(created_at):
            self._close_quietly(raw_conn)
            with self._lock:
                self._active_connections = max(0, self._active_connections - 1)
            return

        try:
            self._pool.put_nowait((raw_conn, created_at, time.monotonic()))
        except queue.Full:
            self._close_quietly(raw_conn)
            with self._lock:
                self._active_connections = max(0, self._active_connections - 1)

    def close_all(self) -> None:
        self._closed = True
        while True:
            try:
                raw_conn, _, _ = self._pool.get_nowait()
                self._close_quietly(raw_conn)
                with self._lock:
                    self._active_connections = max(0, self._active_connections - 1)
            except queue.Empty:
                break

    def stats(self) -> dict[str, Any]:
        return {
            "enabled": True,
            "pool_size": self._pool.qsize(),
            "max_size": self.max_size,
            "active_connections": self._active_connections,
            "pre_ping": self.pre_ping,
            "recycle_seconds": self.recycle_seconds,
        }


_mysql_pool: Optional[MySQLConnectionPool] = None
_pool_init_lock = threading.Lock()


def _get_mysql_pool() -> MySQLConnectionPool:
    global _mysql_pool
    if _mysql_pool is None:
        with _pool_init_lock:
            if _mysql_pool is None:
                _mysql_pool = MySQLConnectionPool(
                    max_size=settings.db_pool_max,
                    pre_ping=settings.db_pool_pre_ping,
                    ping_idle_seconds=settings.db_pool_ping_idle_seconds,
                    recycle_seconds=settings.db_pool_recycle_seconds,
                    timeout_seconds=settings.db_pool_timeout_seconds,
                )
    return _mysql_pool


def close_db_pool() -> None:
    """Closes all pooled MySQL connections cleanly on application shutdown."""
    global _mysql_pool
    if _mysql_pool is not None:
        _mysql_pool.close_all()
        _mysql_pool = None


def get_pool_stats() -> dict[str, Any]:
    """Returns current MySQL connection pool statistics for health reporting."""
    if settings.db_driver != "mysql":
        return {"enabled": False, "driver": settings.db_driver}
    if _mysql_pool is None:
        return {"enabled": True, "initialized": False, "max_size": settings.db_pool_max}
    return _mysql_pool.stats()


@contextmanager
def get_db_connection():
    if settings.db_driver == "mysql":
        pool = _get_mysql_pool()
        raw_conn = None
        created_at = 0.0
        try:
            raw_conn, created_at = pool.acquire()
        except Exception as e:
            if not settings.db_allow_sqlite_fallback:
                logger.exception("TiDB/MySQL connection failed and SQLite fallback is disabled.")
                raise RuntimeError("Configured TiDB/MySQL database is unavailable; SQLite fallback is disabled.") from e
            logger.warning("Could not acquire MySQL connection from pool (%s), falling back to local SQLite", e)

        if raw_conn is not None:
            wrapped_conn = UniversalConnection(raw_conn, is_mysql=True)
            broken = False
            try:
                yield wrapped_conn
                wrapped_conn.commit()
            except (pymysql.err.OperationalError, pymysql.err.InterfaceError):
                broken = True
                try:
                    wrapped_conn.rollback()
                except Exception:
                    pass
                raise
            except Exception:
                try:
                    wrapped_conn.rollback()
                except Exception:
                    pass
                raise
            finally:
                pool.release(raw_conn, created_at, broken=broken)
            return

    # SQLite fallback / default
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    db_path = os.path.join(base_dir, "local_fallback.db")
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
    """Initializes schema on startup using the active connection driver (MySQL or SQLite fallback)."""
    with get_db_connection() as conn:
        is_mysql = getattr(conn, "_is_mysql", False)
        schema_file = "schema_mysql.sql" if is_mysql else "schema.sql"
        schema_path = os.path.abspath(
            os.path.join(os.path.dirname(__file__), "..", "..", "resources", schema_file)
        )
        if not os.path.exists(schema_path):
            logger.warning("Schema file not found at %s", schema_path)
            return

        logger.info("Initializing schema from %s (is_mysql=%s)", schema_path, is_mysql)
        with open(schema_path, "r", encoding="utf-8") as f:
            ddl_script = f.read()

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

        # Ensure users.password_hash and telemetry/camera columns exist on pre-existing tables
        for alter_sql in [
            "ALTER TABLE users ADD COLUMN password_hash VARCHAR(255) NULL",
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

