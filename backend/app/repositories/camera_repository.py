import sqlite3
from typing import Optional, List, Dict, Any
from fastapi import Depends
from app.core.database import get_db
from app.core.config import settings
from app.core.camera_crypto import encrypt_camera_source

class CameraRepository:
    def __init__(self, cursor: sqlite3.Cursor = Depends(get_db)):
        self.cursor = cursor

    def find_all(self) -> List[Dict[str, Any]]:
        query = """
            SELECT id, camera_id, name, NULL AS camera_url, zone_id, NULL AS rtsp_url, is_streaming, fps, status, last_frame_time, created_at 
            FROM cameras 
            ORDER BY id ASC
        """
        self.cursor.execute(query)
        return self.cursor.fetchall()

    def find_by_id(self, id: int) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, camera_id, name, NULL AS camera_url, zone_id, NULL AS rtsp_url, is_streaming, fps, status, last_frame_time, created_at 
            FROM cameras 
            WHERE id = ?
        """
        self.cursor.execute(query, (id,))
        return self.cursor.fetchone()

    def find_by_camera_id(self, camera_id: str) -> Optional[Dict[str, Any]]:
        query = """
            SELECT id, camera_id, name, NULL AS camera_url, zone_id, NULL AS rtsp_url, is_streaming, fps, status, last_frame_time, created_at 
            FROM cameras 
            WHERE camera_id = ?
        """
        self.cursor.execute(query, (camera_id,))
        return self.cursor.fetchone()

    def find_by_zone_id(self, zone_id: int) -> List[Dict[str, Any]]:
        query = """
            SELECT id, camera_id, name, NULL AS camera_url, zone_id, NULL AS rtsp_url, is_streaming, fps, status, last_frame_time, created_at 
            FROM cameras 
            WHERE zone_id = ?
            ORDER BY id ASC
        """
        self.cursor.execute(query, (zone_id,))
        return self.cursor.fetchall()

    def create(self, camera_data: Dict[str, Any]) -> Dict[str, Any]:
        # Source credentials are configured through the stream API, which encrypts them.
        camera_url = encrypt_camera_source(camera_data.get("camera_url") or camera_data.get("rtsp_url") or settings.camera_default_url or "")
        query = """
            INSERT INTO cameras (camera_id, name, camera_url, zone_id, rtsp_url, is_streaming, fps, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """
        self.cursor.execute(query, (
            camera_data.get("camera_id"),
            camera_data["name"],
            camera_url,
            camera_data.get("zone_id", 1),
            None,
            camera_data.get("is_streaming", 0),
            camera_data.get("fps", 25.0),
            camera_data.get("status", "online")
        ))
        row_id = self.cursor.lastrowid
        return self.find_by_id(row_id)

    def count(self) -> int:
        query = "SELECT COUNT(*) as count FROM cameras"
        self.cursor.execute(query)
        row = self.cursor.fetchone()
        return row["count"] if row else 0

    def count_active(self) -> int:
        query = "SELECT COUNT(*) as count FROM cameras WHERE status = 'online'"
        self.cursor.execute(query)
        row = self.cursor.fetchone()
        return row["count"] if row else 0
