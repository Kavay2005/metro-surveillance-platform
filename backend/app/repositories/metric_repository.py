import sqlite3
from typing import Optional, List, Dict, Any
from fastapi import Depends
from app.core.database import get_db

class MetricRepository:
    def __init__(self, cursor: sqlite3.Cursor = Depends(get_db)):
        self.cursor = cursor

    def find_all(self, limit: int = 100) -> List[Dict[str, Any]]:
        query = """
            SELECT id, zone_id, occupancy, entries, exits, density_level, timestamp 
            FROM metrics 
            ORDER BY timestamp DESC 
            LIMIT ?
        """
        self.cursor.execute(query, (limit,))
        return self.cursor.fetchall()

    def find_by_zone_id(self, zone_id: int, limit: int = 50) -> List[Dict[str, Any]]:
        query = """
            SELECT id, zone_id, occupancy, entries, exits, density_level, timestamp 
            FROM metrics 
            WHERE zone_id = ? 
            ORDER BY timestamp DESC 
            LIMIT ?
        """
        self.cursor.execute(query, (zone_id, limit))
        return self.cursor.fetchall()

    def get_latest_metric_per_zone(self) -> List[Dict[str, Any]]:
        query = """
            SELECT m.id, m.zone_id, m.occupancy, m.entries, m.exits, m.density_level, m.timestamp
            FROM metrics m
            INNER JOIN (
                SELECT zone_id, MAX(timestamp) as max_ts
                FROM metrics
                GROUP BY zone_id
            ) latest ON m.zone_id = latest.zone_id AND m.timestamp = latest.max_ts
        """
        self.cursor.execute(query)
        return self.cursor.fetchall()

    def create(self, metric_data: Dict[str, Any]) -> Dict[str, Any]:
        query = """
            INSERT INTO metrics (zone_id, occupancy, entries, exits, density_level)
            VALUES (?, ?, ?, ?, ?)
        """
        self.cursor.execute(query, (
            metric_data["zone_id"],
            metric_data["occupancy"],
            metric_data.get("entries", 0),
            metric_data.get("exits", 0),
            metric_data.get("density_level", "normal")
        ))
        metric_id = self.cursor.lastrowid
        self.cursor.execute(
            "SELECT id, zone_id, occupancy, entries, exits, density_level, timestamp FROM metrics WHERE id = ?",
            (metric_id,)
        )
        return self.cursor.fetchone()

    def get_footfall_totals(self) -> Dict[str, int]:
        query = "SELECT COALESCE(SUM(entries), 0) as total_entries, COALESCE(SUM(exits), 0) as total_exits FROM metrics"
        self.cursor.execute(query)
        row = self.cursor.fetchone()
        if row:
            return {
                "total_entries": int(row.get("total_entries", 0)),
                "total_exits": int(row.get("total_exits", 0))
            }
        return {"total_entries": 0, "total_exits": 0}
