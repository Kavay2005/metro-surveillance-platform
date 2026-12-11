import logging
from typing import Optional, List, Dict, Any
from fastapi import Depends
from app.core.database import get_db
from app.core.config import settings

logger = logging.getLogger("metro_platform.telemetry_repository")

class TelemetryRepository:
    def __init__(self, cursor = Depends(get_db)):
        self.cursor = cursor
        self.is_mysql = getattr(cursor, "_is_mysql", False) or (settings.db_driver == "mysql")

    def upsert_crowd_density(
        self,
        camera_id: int,
        camera_url: str,
        zone_id: int,
        person_count: int,
        density_value: float,
        density_level: str,
        head_count: int = 0
    ) -> None:
        if self.is_mysql:
            query = """
                INSERT INTO crowd_density (camera_id, camera_url, zone_id, person_count, head_count, density_value, density_level, timestamp)
                VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON DUPLICATE KEY UPDATE
                    camera_url=VALUES(camera_url),
                    zone_id=VALUES(zone_id),
                    person_count=VALUES(person_count),
                    head_count=VALUES(head_count),
                    density_value=VALUES(density_value),
                    density_level=VALUES(density_level),
                    timestamp=CURRENT_TIMESTAMP
            """
        else:
            query = """
                INSERT INTO crowd_density (camera_id, camera_url, zone_id, person_count, head_count, density_value, density_level, timestamp)
                VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(camera_id) DO UPDATE SET
                    camera_url=excluded.camera_url,
                    zone_id=excluded.zone_id,
                    person_count=excluded.person_count,
                    head_count=excluded.head_count,
                    density_value=excluded.density_value,
                    density_level=excluded.density_level,
                    timestamp=CURRENT_TIMESTAMP
            """
        self.cursor.execute(query, (camera_id, camera_url, zone_id, person_count, head_count, density_value, density_level))

    def upsert_fall_track(
        self,
        camera_id: int,
        track_id: int,
        status: str,
        confidence: float
    ) -> bool:
        """
        Upserts active track and returns True if status transitioned from 'NOT_FALL' to 'FALL'.
        """
        # 1. Check previous status
        check_query = "SELECT status FROM fall_tracks WHERE camera_id = ? AND track_id = ?"
        self.cursor.execute(check_query, (camera_id, track_id))
        prev_row = self.cursor.fetchone()
        
        transitioned = False
        if status == "FALL":
            if not prev_row or prev_row.get("status") == "NOT_FALL":
                transitioned = True

        # 2. Upsert
        if self.is_mysql:
            upsert_query = """
                INSERT INTO fall_tracks (camera_id, track_id, status, confidence, timestamp)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON DUPLICATE KEY UPDATE
                    status=VALUES(status),
                    confidence=VALUES(confidence),
                    timestamp=CURRENT_TIMESTAMP
            """
        else:
            upsert_query = """
                INSERT INTO fall_tracks (camera_id, track_id, status, confidence, timestamp)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(camera_id, track_id) DO UPDATE SET
                    status=excluded.status,
                    confidence=excluded.confidence,
                    timestamp=CURRENT_TIMESTAMP
            """
        self.cursor.execute(upsert_query, (camera_id, track_id, status, confidence))
        return transitioned

    def insert_detection_history(
        self,
        camera_id: int,
        zone_id: int,
        person_count: int,
        density_value: float,
        fall_count: int,
        alerts_sent: int,
        head_count: int = 0
    ) -> Dict[str, Any]:
        query = """
            INSERT INTO detection_histories (camera_id, zone_id, person_count, head_count, density_value, fall_count, alerts_sent, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
        """
        self.cursor.execute(query, (camera_id, zone_id, person_count, head_count, density_value, fall_count, alerts_sent))
        return {
            "camera_id": camera_id,
            "zone_id": zone_id,
            "person_count": person_count,
            "head_count": head_count,
            "density_value": density_value,
            "fall_count": fall_count,
            "alerts_sent": alerts_sent
        }

    def clear_fall_tracks_by_camera(self, camera_id: int) -> None:
        """Clears ephemeral fall_tracks when a camera stream stops."""
        query = "DELETE FROM fall_tracks WHERE camera_id = ?"
        self.cursor.execute(query, (camera_id,))

    def prune_stale_tracks(self, camera_id: int, seconds: int = 10) -> None:
        """Prunes ghost tracks older than N seconds."""
        if self.is_mysql:
            query = f"DELETE FROM fall_tracks WHERE camera_id = ? AND timestamp < NOW() - INTERVAL {seconds} SECOND"
        else:
            query = f"DELETE FROM fall_tracks WHERE camera_id = ? AND timestamp < datetime('now', '-{seconds} seconds')"
        self.cursor.execute(query, (camera_id,))

    def get_live_telemetry(self, camera_id: int) -> Dict[str, Any]:
        """Fetches live crowd density snapshot, active tracks, and unacknowledged alerts."""
        # 1. Crowd Density
        crowd_q = """
            SELECT camera_id, camera_url, zone_id, person_count, head_count, density_value, density_level, timestamp
            FROM crowd_density
            WHERE camera_id = ?
        """
        self.cursor.execute(crowd_q, (camera_id,))
        crowd_row = self.cursor.fetchone() or {
            "camera_id": camera_id,
            "camera_url": "",
            "zone_id": 1,
            "person_count": 0,
            "head_count": 0,
            "density_value": 0.0,
            "density_level": "LOW",
            "timestamp": None
        }

        # 2. Active Tracks
        tracks_q = """
            SELECT camera_id, track_id, status, confidence, timestamp
            FROM fall_tracks
            WHERE camera_id = ?
            ORDER BY track_id ASC
        """
        self.cursor.execute(tracks_q, (camera_id,))
        tracks = self.cursor.fetchall() or []

        # 3. Recent Alerts
        alerts_q = """
            SELECT id, camera_id, zone_id, track_id, alert_type, severity, message, timestamp
            FROM alerts
            WHERE camera_id = ?
            ORDER BY timestamp DESC
            LIMIT 5
        """
        self.cursor.execute(alerts_q, (camera_id,))
        recent_alerts = self.cursor.fetchall() or []

        return {
            "crowd": crowd_row,
            "tracks": tracks,
            "alerts": recent_alerts
        }

    def get_history(self, camera_id: int, limit: int = 50) -> List[Dict[str, Any]]:
        """Queries detection_histories for Chart.js rendering in chronological order."""
        query = """
            SELECT id, camera_id, zone_id, person_count, head_count, density_value, fall_count, alerts_sent, timestamp
            FROM detection_histories
            WHERE camera_id = ?
            ORDER BY timestamp DESC
            LIMIT ?
        """
        self.cursor.execute(query, (camera_id, limit))
        rows = self.cursor.fetchall() or []
        rows.reverse() # Chronological ascending for Chart.js X-axis
        return rows
