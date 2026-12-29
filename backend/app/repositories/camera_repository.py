import sqlite3
from typing import Optional, List, Dict, Any
from fastapi import Depends
from app.core.database import get_db
from app.core.config import settings
from app.core.camera_crypto import encrypt_camera_source, mask_camera_source

class CameraRepository:
    _SELECT_COLS = (
        "c.id, c.camera_id, c.name, NULL AS camera_url, c.zone_id, z.name AS zone_name, NULL AS rtsp_url, "
        "c.camera_url AS _raw_camera_url, c.is_streaming, c.fps, c.status, c.last_frame_time, c.created_at"
    )

    def __init__(self, cursor: sqlite3.Cursor = Depends(get_db)):
        self.cursor = cursor

    @staticmethod
    def _sanitize_row(row: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        if not row:
            return None
        raw = row.pop("_raw_camera_url", "") or ""
        row["source_configured"] = bool(str(raw).strip())
        row["masked_source"] = mask_camera_source(raw) if raw else ""
        return row

    def find_all(self) -> List[Dict[str, Any]]:
        query = f"""
            SELECT {self._SELECT_COLS}
            FROM cameras c
            LEFT JOIN zones z ON c.zone_id = z.id
            ORDER BY c.id ASC
        """
        self.cursor.execute(query)
        return [self._sanitize_row(r) for r in self.cursor.fetchall()]

    def find_by_id(self, id: int) -> Optional[Dict[str, Any]]:
        query = f"""
            SELECT {self._SELECT_COLS}
            FROM cameras c
            LEFT JOIN zones z ON c.zone_id = z.id
            WHERE c.id = ?
        """
        self.cursor.execute(query, (id,))
        return self._sanitize_row(self.cursor.fetchone())

    def find_by_camera_id(self, camera_id: str) -> Optional[Dict[str, Any]]:
        query = f"""
            SELECT {self._SELECT_COLS}
            FROM cameras c
            LEFT JOIN zones z ON c.zone_id = z.id
            WHERE c.camera_id = ?
        """
        self.cursor.execute(query, (camera_id,))
        return self._sanitize_row(self.cursor.fetchone())

    def find_by_zone_id(self, zone_id: int) -> List[Dict[str, Any]]:
        query = f"""
            SELECT {self._SELECT_COLS}
            FROM cameras c
            LEFT JOIN zones z ON c.zone_id = z.id
            WHERE c.zone_id = ?
            ORDER BY c.id ASC
        """
        self.cursor.execute(query, (zone_id,))
        return [self._sanitize_row(r) for r in self.cursor.fetchall()]

    def create(self, camera_data: Dict[str, Any]) -> Dict[str, Any]:
        # Source credentials are configured through the stream/camera API, which encrypts them.
        raw_url = (camera_data.get("camera_url") or camera_data.get("rtsp_url") or settings.camera_default_url or "").strip()
        camera_url = encrypt_camera_source(raw_url) if raw_url else ""
        camera_code = (camera_data.get("camera_id") or "").strip()
        if not camera_code:
            self.cursor.execute("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM cameras")
            next_row = self.cursor.fetchone()
            next_id = int(next_row["next_id"]) if next_row else 1
            camera_code = f"CAM-{next_id:02d}"
        query = """
            INSERT INTO cameras (camera_id, name, camera_url, zone_id, rtsp_url, is_streaming, fps, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """
        self.cursor.execute(query, (
            camera_code,
            camera_data["name"],
            camera_url,
            camera_data.get("zone_id", 1) or 1,
            None,
            camera_data.get("is_streaming", 0),
            camera_data.get("fps", 25.0),
            camera_data.get("status", "offline")
        ))
        row_id = self.cursor.lastrowid
        return self.find_by_id(row_id)

    def update(self, id: int, camera_data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        fields: List[str] = []
        values: List[Any] = []
        if camera_data.get("name") is not None:
            fields.append("name = ?")
            values.append(camera_data["name"].strip())
        if camera_data.get("zone_id") is not None:
            fields.append("zone_id = ?")
            values.append(int(camera_data["zone_id"]))
        if camera_data.get("fps") is not None:
            fields.append("fps = ?")
            values.append(float(camera_data["fps"]))
        if camera_data.get("status") is not None:
            fields.append("status = ?")
            values.append(camera_data["status"])
        raw_url = camera_data.get("camera_url") if camera_data.get("camera_url") is not None else camera_data.get("rtsp_url")
        if raw_url is not None:
            cleaned = raw_url.strip()
            fields.append("camera_url = ?")
            values.append(encrypt_camera_source(cleaned) if cleaned else "")
        if not fields:
            return self.find_by_id(id)
        values.append(id)
        self.cursor.execute(f"UPDATE cameras SET {', '.join(fields)} WHERE id = ?", tuple(values))
        return self.find_by_id(id)

    def delete(self, id: int) -> bool:
        self.cursor.execute("DELETE FROM cameras WHERE id = ?", (id,))
        return self.cursor.rowcount > 0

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
