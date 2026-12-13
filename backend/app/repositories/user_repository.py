import sqlite3
from typing import Optional, List, Dict, Any
from fastapi import Depends
from app.core.database import get_db

class UserRepository:
    def __init__(self, cursor: sqlite3.Cursor = Depends(get_db)):
        self.cursor = cursor

    def find_all(self) -> List[Dict[str, Any]]:
        query = """
            SELECT id, first_name, last_name, username, email, hashed_password, 
                   phone_number, role, is_active, created_at 
            FROM users 
            ORDER BY id ASC
        """
        self.cursor.execute(query)
        return self.cursor.fetchall()

    def find_by_id(self, user_id: int) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, first_name, last_name, username, email, hashed_password, 
                   phone_number, role, is_active, created_at 
            FROM users 
            WHERE id = ?
        """
        self.cursor.execute(query, (user_id,))
        return self.cursor.fetchone()

    def find_by_username(self, username: str) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, first_name, last_name, username, email, hashed_password, 
                   phone_number, role, is_active, created_at 
            FROM users 
            WHERE username = ?
        """
        self.cursor.execute(query, (username,))
        return self.cursor.fetchone()

    def find_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, first_name, last_name, username, email, hashed_password, 
                   phone_number, role, is_active, created_at 
            FROM users 
            WHERE email = ?
        """
        self.cursor.execute(query, (email,))
        return self.cursor.fetchone()

    def find_by_identifier(self, identifier: str) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, first_name, last_name, username, email, hashed_password, 
                   phone_number, role, is_active, created_at 
            FROM users 
            WHERE username = ? OR email = ?
        """
        self.cursor.execute(query, (identifier, identifier))
        return self.cursor.fetchone()

    def create(self, user_data: Dict[str, Any]) -> Dict[str, Any]:
        query = """
            INSERT INTO users (first_name, last_name, username, email, password_hash, hashed_password, phone_number, role, is_active)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """
        self.cursor.execute(query, (
            user_data.get("first_name"),
            user_data.get("last_name"),
            user_data["username"],
            user_data["email"],
            user_data["hashed_password"],
            user_data["hashed_password"],
            user_data.get("phone_number"),
            user_data.get("role", "OPERATOR"),
            1 if user_data.get("is_active", True) else 0
        ))
        user_id = self.cursor.lastrowid
        return self.find_by_id(user_id)

    def count(self) -> int:
        query = "SELECT COUNT(*) as count FROM users"
        self.cursor.execute(query)
        row = self.cursor.fetchone()
        return row["count"] if row else 0
