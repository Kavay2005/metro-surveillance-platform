import logging
from typing import Dict, Optional, Any
from app.core.database import get_db_connection
from app.core.config import settings
from app.vision.vision_pipeline import VisionPipeline

logger = logging.getLogger("metro_platform.stream_service")

class StreamService:
    def __init__(self):
        self._active_pipelines: Dict[int, VisionPipeline] = {}
        self._preloaded_models: Optional[Dict[str, Any]] = None

    def set_models(self, models: Dict[str, Any]) -> None:
        """Stores startup-loaded models so every stream reuses them without reloading."""
        self._preloaded_models = models

    def get_pipeline(self, camera_id: int) -> Optional[VisionPipeline]:
        return self._active_pipelines.get(camera_id)

    def is_streaming(self, camera_id: int) -> bool:
        pipeline = self._active_pipelines.get(camera_id)
        return pipeline is not None and pipeline.is_running

    def start_stream(self, camera_id: int, camera_url: Optional[str] = None) -> VisionPipeline:
        """Starts an active vision pipeline for the specified camera."""
        if not self._preloaded_models:
            raise RuntimeError("Startup models not set on StreamService")

        # Stop existing pipeline if running
        if camera_id in self._active_pipelines:
            self.stop_stream(camera_id)

        # Lookup camera and zone details from database
        with get_db_connection() as conn:
            cur = conn.cursor()
            cur.execute("SELECT id, name, camera_url, zone_id FROM cameras WHERE id = ?", (camera_id,))
            camera = cur.fetchone()

            if not camera:
                default_url = (camera_url or settings.camera_default_url or "").strip()
                if not default_url:
                    raise ValueError("No camera URL provided. Paste your camera or tunnel URL and click Connect.")
                cur.execute(
                    "INSERT INTO cameras (id, name, camera_url, zone_id, is_streaming) VALUES (?, ?, ?, 1, 1)",
                    (camera_id, f"IP Cam #{camera_id}", default_url)
                )
                zone_id = 1
                effective_url = default_url
            else:
                effective_url = (
                    camera_url.strip()
                    if (camera_url and camera_url.strip())
                    else (camera.get("camera_url") or settings.camera_default_url or "").strip()
                )
                if not effective_url:
                    raise ValueError("No camera URL provided. Paste your camera or tunnel URL and click Connect.")
                zone_id = camera.get("zone_id", 1) or 1
                cur.execute("UPDATE cameras SET is_streaming = 1, camera_url = ? WHERE id = ?", (effective_url, camera_id))

            # Fetch zone area
            area_sq_m = 50.0
            try:
                cur.execute("SELECT area_sq_meters FROM zones WHERE id = ?", (zone_id,))
                z = cur.fetchone()
                if z and z.get("area_sq_meters"):
                    area_sq_m = float(z["area_sq_meters"])
            except Exception:
                area_sq_m = 50.0

        pipeline = VisionPipeline(
            camera_id=camera_id,
            camera_url=effective_url,
            zone_id=zone_id,
            area_sq_meters=area_sq_m,
            preloaded_models=self._preloaded_models,
        )
        pipeline.start()
        self._active_pipelines[camera_id] = pipeline
        logger.info("Stream started successfully for camera #%d on %s", camera_id, effective_url)
        return pipeline

    def stop_stream(self, camera_id: int):
        """Stops the active vision pipeline and resets ephemeral fall_tracks table."""
        pipeline = self._active_pipelines.pop(camera_id, None)
        if pipeline:
            pipeline.stop()

        with get_db_connection() as conn:
            cur = conn.cursor()
            cur.execute("UPDATE cameras SET is_streaming = 0 WHERE id = ?", (camera_id,))
            cur.execute("DELETE FROM fall_tracks WHERE camera_id = ?", (camera_id,))
        logger.info("Stream stopped and fall_tracks cleared for camera #%d", camera_id)

    def stop_all_streams(self):
        """Shutdown hook to safely release all camera threads and resources."""
        logger.info("Shutting down all active camera streams (%d active)...", len(self._active_pipelines))
        for camera_id in list(self._active_pipelines.keys()):
            try:
                self.stop_stream(camera_id)
            except Exception as e:
                logger.error("Error stopping camera #%d on shutdown: %s", camera_id, e)
        self._active_pipelines.clear()

# Global stream service singleton
stream_service = StreamService()
