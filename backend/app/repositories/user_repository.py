import hashlib
from typing import Any, Dict, List, Optional

from fastapi import Depends

from app.core.database import get_db


class UserRepository:
    def __init__(self, cursor: Any = Depends(get_db)):
        self.cursor = cursor
        self.is_mysql = bool(getattr(cursor, "_is_mysql", False))

    _USER_COLUMNS = """
        id, first_name, last_name, username, email, hashed_password,
        phone_number, role, is_active, must_change_password,
        password_expires_at, created_at
    """

    def find_all(self) -> List[Dict[str, Any]]:
        self.cursor.execute(
            "SELECT id, first_name, last_name, username, email, phone_number, role, "
            "is_active, must_change_password, created_at FROM users ORDER BY id ASC"
        )
        return self.cursor.fetchall()

    def find_by_id(self, user_id: int) -> Optional[Dict[str, Any]]:
        self.cursor.execute(f"SELECT {self._USER_COLUMNS} FROM users WHERE id = ?", (user_id,))
        return self.cursor.fetchone()

    def find_by_username(self, username: str) -> Optional[Dict[str, Any]]:
        self.cursor.execute(f"SELECT {self._USER_COLUMNS} FROM users WHERE username = ?", (username,))
        return self.cursor.fetchone()

    def find_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        self.cursor.execute(f"SELECT {self._USER_COLUMNS} FROM users WHERE email = ?", (email,))
        return self.cursor.fetchone()

    def find_by_identifier(self, identifier: str) -> Optional[Dict[str, Any]]:
        self.cursor.execute(
            f"SELECT {self._USER_COLUMNS} FROM users WHERE username = ? OR email = ?",
            (identifier, identifier),
        )
        return self.cursor.fetchone()

    def create(self, user_data: Dict[str, Any]) -> Dict[str, Any]:
        self.cursor.execute(
            "INSERT INTO users (first_name, last_name, username, email, password_hash, "
            "hashed_password, phone_number, role, is_active, must_change_password) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                user_data.get("first_name"), user_data.get("last_name"),
                user_data["username"], user_data["email"],
                user_data["hashed_password"], user_data["hashed_password"],
                user_data.get("phone_number"), user_data.get("role", "OPERATOR"),
                1 if user_data.get("is_active", True) else 0,
                1 if user_data.get("must_change_password", False) else 0,
            ),
        )
        return self.find_by_id(self.cursor.lastrowid)

    def count_active_admins(self) -> int:
        self.cursor.execute("SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN' AND is_active = 1")
        row = self.cursor.fetchone()
        return int(row["count"]) if row else 0

    def is_temporary_password_expired(self, user_id: int) -> bool:
        now_expr = "NOW()" if self.is_mysql else "datetime('now')"
        self.cursor.execute(
            f"SELECT CASE WHEN password_expires_at IS NOT NULL "
            f"AND password_expires_at < {now_expr} THEN 1 ELSE 0 END AS expired "
            "FROM users WHERE id = ?",
            (user_id,),
        )
        row = self.cursor.fetchone()
        return bool(row and row.get("expired"))

    def upsert_bootstrap_admin(
        self,
        email: str,
        password_hash: str,
        expires_hours: int,
    ) -> Dict[str, Any]:
        hours = max(1, min(int(expires_hours), 48))
        expiry_expr = (
            "DATE_ADD(NOW(), INTERVAL ? HOUR)"
            if self.is_mysql
            else "datetime('now', '+' || ? || ' hours')"
        )
        existing = self.find_by_email(email)
        if existing:
            self.cursor.execute(
                f"UPDATE users SET password_hash = ?, hashed_password = ?, role = 'ADMIN', "
                f"is_active = 1, must_change_password = 1, password_expires_at = {expiry_expr} WHERE id = ?",
                (password_hash, password_hash, hours, existing["id"]),
            )
            return self.find_by_id(existing["id"])

        username = email.split("@", 1)[0][:45] or "metro-admin"
        if self.find_by_username(username):
            digest = hashlib.sha256(email.encode("utf-8")).hexdigest()[:8]
            username = f"metro-admin-{digest}"
        self.cursor.execute(
            "INSERT INTO users (first_name, last_name, username, email, password_hash, "
            "hashed_password, role, is_active, must_change_password, password_expires_at) "
            f"VALUES (?, ?, ?, ?, ?, ?, 'ADMIN', 1, 1, {expiry_expr})",
            ("Metro", "Administrator", username, email, password_hash, password_hash, hours),
        )
        return self.find_by_id(self.cursor.lastrowid)

    def set_permanent_password(self, user_id: int, password_hash: str) -> Dict[str, Any]:
        self.cursor.execute(
            "UPDATE users SET password_hash = ?, hashed_password = ?, "
            "must_change_password = 0, password_expires_at = NULL WHERE id = ?",
            (password_hash, password_hash, user_id),
        )
        return self.find_by_id(user_id)

    def count(self) -> int:
        self.cursor.execute("SELECT COUNT(*) AS count FROM users")
        row = self.cursor.fetchone()
        return int(row["count"]) if row else 0
