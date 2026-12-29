import sqlite3
from typing import Optional, List, Dict, Any
from fastapi import Depends
from app.core.database import get_db

class ZoneRepository:
    def __init__(self, cursor: sqlite3.Cursor = Depends(get_db)):
        self.cursor = cursor

    def find_all(self) -> List[Dict[str, Any]]:
        query = """
            SELECT id, name, code, description, capacity, warning_threshold, 
                   critical_threshold, current_occupancy, density_level, created_at, updated_at 
            FROM zones 
            ORDER BY id ASC
        """
        self.cursor.execute(query)
        return self.cursor.fetchall()

    def find_by_id(self, zone_id: int) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, name, code, description, capacity, warning_threshold, 
                   critical_threshold, current_occupancy, density_level, created_at, updated_at 
            FROM zones 
            WHERE id = ?
        """
        self.cursor.execute(query, (zone_id,))
        return self.cursor.fetchone()

    def find_by_code(self, code: str) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, name, code, description, capacity, warning_threshold, 
                   critical_threshold, current_occupancy, density_level, created_at, updated_at 
            FROM zones 
            WHERE code = ?
        """
        self.cursor.execute(query, (code,))
        return self.cursor.fetchone()

    def find_by_name(self, name: str) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, name, code, description, capacity, warning_threshold, 
                   critical_threshold, current_occupancy, density_level, created_at, updated_at 
            FROM zones 
            WHERE LOWER(name) = LOWER(?)
        """
        self.cursor.execute(query, (name.strip(),))
        return self.cursor.fetchone()

    def create(self, zone_data: Dict[str, Any]) -> Dict[str, Any]:
        if zone_data.get("id") is not None:
            query = """
                INSERT INTO zones (id, name, code, description, capacity, warning_threshold, critical_threshold, current_occupancy, density_level)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """
            self.cursor.execute(query, (
                zone_data["id"],
                zone_data["name"],
                zone_data["code"],
                zone_data.get("description"),
                zone_data.get("capacity", 100),
                zone_data.get("warning_threshold", 70),
                zone_data.get("critical_threshold", 90),
                zone_data.get("current_occupancy", 0),
                zone_data.get("density_level", "normal")
            ))
            return self.find_by_id(zone_data["id"])

        query = """
            INSERT INTO zones (name, code, description, capacity, warning_threshold, critical_threshold, current_occupancy, density_level)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """
        self.cursor.execute(query, (
            zone_data["name"],
            zone_data["code"],
            zone_data.get("description"),
            zone_data.get("capacity", 100),
            zone_data.get("warning_threshold", 70),
            zone_data.get("critical_threshold", 90),
            zone_data.get("current_occupancy", 0),
            zone_data.get("density_level", "normal")
        ))
        return self.find_by_id(self.cursor.lastrowid)

    def get_or_create_by_name(self, name: str) -> Dict[str, Any]:
        cleaned = name.strip()
        existing = self.find_by_name(cleaned)
        if existing:
            return existing
        self.cursor.execute("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM zones")
        next_row = self.cursor.fetchone()
        next_id = int(next_row["next_id"]) if next_row else 1
        code = f"ZONE-{next_id:02d}"
        return self.create({
            "name": cleaned,
            "code": code,
            "capacity": 50,
            "warning_threshold": 35,
            "critical_threshold": 45,
        })

    def update(self, zone_id: int, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        fields: List[str] = []
        values: List[Any] = []
        for col in ("name", "code", "description", "capacity", "warning_threshold", "critical_threshold", "current_occupancy", "density_level"):
            if data.get(col) is not None:
                fields.append(f"{col} = ?")
                values.append(data[col].strip() if isinstance(data[col], str) else data[col])
        if not fields:
            return self.find_by_id(zone_id)
        fields.append("updated_at = CURRENT_TIMESTAMP")
        values.append(zone_id)
        self.cursor.execute(f"UPDATE zones SET {', '.join(fields)} WHERE id = ?", tuple(values))
        return self.find_by_id(zone_id)

    def update_occupancy(self, zone_id: int, current_occupancy: int, density_level: str) -> Optional[Dict[str, Any]]:
        query = """
            UPDATE zones 
            SET current_occupancy = ?, density_level = ?, updated_at = CURRENT_TIMESTAMP 
            WHERE id = ?
        """
        self.cursor.execute(query, (current_occupancy, density_level, zone_id))
        return self.find_by_id(zone_id)

    def count(self) -> int:
        query = "SELECT COUNT(*) as count FROM zones"
        self.cursor.execute(query)
        row = self.cursor.fetchone()
        return row["count"] if row else 0
