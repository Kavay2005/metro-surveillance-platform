import sqlite3
from typing import Optional, List, Dict, Any
from fastapi import Depends
from app.core.database import get_db

class AlertRepository:
    def __init__(self, cursor: sqlite3.Cursor = Depends(get_db)):
        self.cursor = cursor

    def find_all(self, limit: int = 100, status_filter: Optional[str] = None) -> List[Dict[str, Any]]:
        if status_filter:
            query = """
                SELECT id, alert_type, severity, zone_id, camera_id, confidence, 
                       message, clip_url, status, acknowledged_by, acknowledged_at, timestamp 
                FROM alerts 
                WHERE status = ? 
                ORDER BY timestamp DESC 
                LIMIT ?
            """
            self.cursor.execute(query, (status_filter, limit))
        else:
            query = """
                SELECT id, alert_type, severity, zone_id, camera_id, confidence, 
                       message, clip_url, status, acknowledged_by, acknowledged_at, timestamp 
                FROM alerts 
                ORDER BY timestamp DESC 
                LIMIT ?
            """
            self.cursor.execute(query, (limit,))
        return self.cursor.fetchall()

    def find_by_id(self, alert_id: int) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, alert_type, severity, zone_id, camera_id, confidence, 
                   message, clip_url, status, acknowledged_by, acknowledged_at, timestamp 
            FROM alerts 
            WHERE id = ?
        """
        self.cursor.execute(query, (alert_id,))
        return self.cursor.fetchone()

    def create(self, alert_data: Dict[str, Any]) -> Dict[str, Any]:
        query = """
            INSERT INTO alerts (alert_type, severity, zone_id, camera_id, confidence, message, clip_url, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """
        self.cursor.execute(query, (
            alert_data["alert_type"],
            alert_data.get("severity", "medium"),
            alert_data.get("zone_id"),
            alert_data.get("camera_id"),
            alert_data.get("confidence", 1.0),
            alert_data["message"],
            alert_data.get("clip_url"),
            alert_data.get("status", "active")
        ))
        alert_id = self.cursor.lastrowid
        return self.find_by_id(alert_id)

    def acknowledge(self, alert_id: int, operator_name: str) -> Optional[Dict[str, Any]]:
        query = """
            UPDATE alerts 
            SET status = 'acknowledged', acknowledged_by = ?, acknowledged_at = CURRENT_TIMESTAMP 
            WHERE id = ?
        """
        self.cursor.execute(query, (operator_name, alert_id))
        return self.find_by_id(alert_id)

    def count_active(self) -> int:
        query = "SELECT COUNT(*) as count FROM alerts WHERE status = 'active'"
        self.cursor.execute(query)
        row = self.cursor.fetchone()
        return row["count"] if row else 0

    def count_critical_active(self) -> int:
        query = "SELECT COUNT(*) as count FROM alerts WHERE status = 'active' AND severity IN ('critical', 'high')"
        self.cursor.execute(query)
        row = self.cursor.fetchone()
        return row["count"] if row else 0

    def get_last_incident_time(self) -> Optional[str]:
        query = "SELECT timestamp FROM alerts ORDER BY timestamp DESC LIMIT 1"
        self.cursor.execute(query)
        row = self.cursor.fetchone()
        if row and row.get("timestamp"):
            return str(row["timestamp"])
        return None
