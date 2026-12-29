import ipaddress
import logging
import threading
from typing import Any, Dict, Optional
from urllib.parse import urlsplit

from app.core.camera_crypto import decrypt_camera_source, encrypt_camera_source
from app.core.config import settings
from app.core.database import get_db_connection
from app.vision.vision_pipeline import VisionPipeline

logger = logging.getLogger("metro_platform.stream_service")

_BLOCKED_METADATA_HOSTS = {
    "169.254.169.254",
    "metadata.google.internal",
    "metadata.goog",
}


class StreamService:
    def __init__(self):
        self._active_pipelines: Dict[int, VisionPipeline] = {}
        self._preloaded_models: Optional[Dict[str, Any]] = None
        self._camera_locks: Dict[int, threading.Lock] = {}
        self._locks_guard = threading.Lock()

    def _get_camera_lock(self, camera_id: int) -> threading.Lock:
        with self._locks_guard:
            lock = self._camera_locks.get(camera_id)
            if lock is None:
                lock = threading.Lock()
                self._camera_locks[camera_id] = lock
            return lock

    def set_models(self, models: Dict[str, Any]) -> None:
        self._preloaded_models = models

    def get_pipeline(self, camera_id: int) -> Optional[VisionPipeline]:
        return self._active_pipelines.get(camera_id)

    def is_streaming(self, camera_id: int) -> bool:
        pipeline = self._active_pipelines.get(camera_id)
        return bool(pipeline and pipeline.is_running and pipeline.latest_frame is not None)

    @staticmethod
    def _validate_source(source: str) -> None:
        value = str(source).strip()
        if value.isdigit():
            return
        parsed = urlsplit(value)
        if parsed.scheme not in ("http", "https", "rtsp", "rtsps") or not parsed.hostname:
            raise ValueError("Use a full HTTP(S) MJPEG/tunnel URL or an RTSP(S) URL.")
        host = parsed.hostname.strip("[]").lower()
        if host in _BLOCKED_METADATA_HOSTS:
            raise ValueError("Cloud metadata hosts cannot be used as camera sources.")
        try:
            ip = ipaddress.ip_address(host)
        except ValueError:
            ip = None
        if ip is not None and (
            ip.is_unspecified
            or str(ip) == "169.254.169.254"
            or (
                isinstance(ip, ipaddress.IPv6Address)
                and ip.ipv4_mapped is not None
                and str(ip.ipv4_mapped) == "169.254.169.254"
            )
        ):
            raise ValueError("This IP address cannot be used as a camera source.")
        is_private_host = host in ("localhost", "localhost.localdomain") or (
            ip is not None and (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved)
        )
        if is_private_host and not settings.allow_private_camera_sources:
            raise ValueError(
                "This backend is deployed in the cloud and cannot reach a phone's private LAN IP. "
                "Run cloudflared on a device on the phone's Wi-Fi and enter its public HTTPS tunnel URL."
            )

    def start_stream(self, camera_id: int, camera_url: Optional[str] = None) -> VisionPipeline:
        if not self._preloaded_models:
            raise RuntimeError("Vision models are not loaded. Check Render startup logs and Hugging Face settings.")
        with self._get_camera_lock(camera_id):
            if camera_id in self._active_pipelines:
                self._stop_stream_locked(camera_id)

            with get_db_connection() as conn:
                cur = conn.cursor()
                cur.execute("SELECT id, name, camera_url, zone_id FROM cameras WHERE id = ?", (camera_id,))
                camera = cur.fetchone()

                if not camera:
                    source = (camera_url or settings.camera_default_url or "").strip()
                    if not source:
                        raise ValueError("No source URL is configured. Enter the camera/tunnel URL and click Connect.")
                    zone_id = 1
                    cur.execute(
                        "INSERT INTO cameras (id, camera_id, name, camera_url, zone_id, is_streaming, status) "
                        "VALUES (?, ?, ?, ?, ?, 0, 'connecting')",
                        (camera_id, f"CAM-{camera_id:02d}", f"IP Cam #{camera_id}", encrypt_camera_source(source), zone_id),
                    )
                else:
                    stored_source = camera.get("camera_url") or ""
                    source = (camera_url or "").strip() or decrypt_camera_source(stored_source) or settings.camera_default_url.strip()
                    if not source:
                        raise ValueError("No camera source is saved. Enter a camera/tunnel URL and click Connect.")
                    zone_id = camera.get("zone_id", 1) or 1
                    # Re-encrypt legacy plaintext rows and any updated source before persisting.
                    cur.execute(
                        "UPDATE cameras SET camera_url = ?, is_streaming = 0, status = 'connecting' WHERE id = ?",
                        (encrypt_camera_source(source), camera_id),
                    )

                self._validate_source(source)
                area_sq_m = 50.0
                try:
                    cur.execute("SELECT area_sq_meters FROM zones WHERE id = ?", (zone_id,))
                    zone = cur.fetchone()
                    if zone and zone.get("area_sq_meters"):
                        area_sq_m = float(zone["area_sq_meters"])
                except Exception:
                    logger.warning("Could not read zone area for camera #%d; using 50 m².", camera_id)

            pipeline = VisionPipeline(
                camera_id=camera_id,
                camera_url=source,
                zone_id=zone_id,
                area_sq_meters=area_sq_m,
                preloaded_models=self._preloaded_models,
            )
            pipeline.start()
            timeout = max(5, min(int(settings.stream_start_timeout_seconds), 60))
            if not pipeline.wait_for_first_frame(timeout):
                error = pipeline.last_error or "No video frame was received."
                pipeline.stop()
                with get_db_connection() as conn:
                    cur = conn.cursor()
                    cur.execute("UPDATE cameras SET is_streaming = 0, status = 'offline' WHERE id = ?", (camera_id,))
                logger.warning("Camera #%d did not deliver a frame before timeout: %s", camera_id, error)
                raise ValueError(
                    f"The source did not deliver a video frame within {timeout} seconds. {error} "
                    "Check that the phone's camera server is running and that the tunnel URL ends in the correct stream path."
                )

            self._active_pipelines[camera_id] = pipeline
            with get_db_connection() as conn:
                cur = conn.cursor()
                cur.execute("UPDATE cameras SET is_streaming = 1, status = 'online' WHERE id = ?", (camera_id,))
            logger.info("Camera #%d delivered its first frame; vision pipeline is running.", camera_id)
            return pipeline

    def _stop_stream_locked(self, camera_id: int) -> None:
        pipeline = self._active_pipelines.pop(camera_id, None)
        if pipeline:
            pipeline.stop()
        with get_db_connection() as conn:
            cur = conn.cursor()
            cur.execute("UPDATE cameras SET is_streaming = 0, status = 'offline' WHERE id = ?", (camera_id,))
            cur.execute("DELETE FROM fall_tracks WHERE camera_id = ?", (camera_id,))
        logger.info("Stopped camera #%d and cleared its active track state.", camera_id)

    def stop_stream(self, camera_id: int) -> None:
        with self._get_camera_lock(camera_id):
            self._stop_stream_locked(camera_id)

    def start_all_streams(self) -> Dict[str, Any]:
        """Starts all cameras in the inventory that have a configured source URL."""
        with get_db_connection() as conn:
            cur = conn.cursor()
            cur.execute("SELECT id, name, camera_url FROM cameras ORDER BY id ASC")
            rows = cur.fetchall()

        started: list[int] = []
        failed: list[Dict[str, Any]] = []
        for row in rows:
            cam_id = int(row["id"])
            raw_url = (row.get("camera_url") or "").strip()
            if not raw_url:
                continue
            try:
                self.start_stream(camera_id=cam_id)
                started.append(cam_id)
            except Exception as exc:
                logger.warning("Batch start failed for camera #%d (%s): %s", cam_id, row.get("name"), exc)
                failed.append({"camera_id": cam_id, "name": row.get("name"), "error": str(exc)})
        return {"started": started, "failed": failed}

    def stop_all_streams(self) -> None:
        logger.info("Stopping %d active camera streams.", len(self._active_pipelines))
        for camera_id in list(self._active_pipelines):
            try:
                self.stop_stream(camera_id)
            except Exception as exc:
                logger.error("Could not stop camera #%d cleanly: %s", camera_id, exc)
        self._active_pipelines.clear()


stream_service = StreamService()
