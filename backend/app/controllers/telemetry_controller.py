import logging
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, Query, status
from app.repositories.telemetry_repository import TelemetryRepository
from app.services.stream_service import stream_service
from app.core.security_deps import get_current_user

logger = logging.getLogger("metro_platform.telemetry_controller")

router = APIRouter(prefix="/telemetry", tags=["Telemetry"], dependencies=[Depends(get_current_user)])

def _enrich_with_live_pipeline(data: Dict[str, Any], camera_id: int) -> Dict[str, Any]:
    pipeline = stream_service.get_pipeline(camera_id)
    if pipeline and pipeline.is_running:
        if "crowd" in data and isinstance(data["crowd"], dict):
            data["crowd"]["person_count"] = pipeline.person_count
            data["crowd"]["head_count"] = getattr(pipeline, "head_count", 0)
            data["crowd"]["density_value"] = pipeline.density_value
            data["crowd"]["density_level"] = pipeline.density_level
        # If DB tracks are empty or slightly lagged, provide live active tracks directly from pipeline
        live_evals = getattr(pipeline, "latest_evaluations", None)
        if live_evals:
            data["tracks"] = [
                {
                    "camera_id": camera_id,
                    "track_id": ev["track_id"],
                    "status": ev["status"],
                    "confidence": ev["confidence"],
                    "timestamp": None
                }
                for ev in live_evals
            ]
    return data

@router.get("/live", status_code=status.HTTP_200_OK)
def get_live_camera_telemetry_query(
    camera_id: int = Query(default=1),
    telemetry_repo: TelemetryRepository = Depends()
):
    data = telemetry_repo.get_live_telemetry(camera_id)
    return _enrich_with_live_pipeline(data, camera_id)

@router.get("/{camera_id}/live", status_code=status.HTTP_200_OK)
def get_live_camera_telemetry_path(
    camera_id: int,
    telemetry_repo: TelemetryRepository = Depends()
):
    data = telemetry_repo.get_live_telemetry(camera_id)
    return _enrich_with_live_pipeline(data, camera_id)

@router.get("/history", status_code=status.HTTP_200_OK)
def get_camera_telemetry_history_query(
    camera_id: int = Query(default=1),
    limit: int = Query(default=50, ge=5, le=200),
    telemetry_repo: TelemetryRepository = Depends()
):
    return telemetry_repo.get_history(camera_id, limit=limit)

@router.get("/{camera_id}/history", status_code=status.HTTP_200_OK)
def get_camera_telemetry_history_path(
    camera_id: int,
    limit: int = Query(default=50, ge=5, le=200),
    telemetry_repo: TelemetryRepository = Depends()
):
    return telemetry_repo.get_history(camera_id, limit=limit)
