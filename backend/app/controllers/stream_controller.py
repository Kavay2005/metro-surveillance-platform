import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.core.security import create_stream_feed_ticket, verify_stream_feed_ticket
from app.core.security_deps import get_current_user
from app.services.stream_service import stream_service

logger = logging.getLogger("metro_platform.stream_controller")
router = APIRouter(prefix="/streams", tags=["Streams"])


class StartStreamRequest(BaseModel):
    camera_url: Optional[str] = None


@router.post("/start-all", status_code=status.HTTP_200_OK)
def start_all_camera_streams(_current_user=Depends(get_current_user)):
    result = stream_service.start_all_streams()
    return {"success": True, **result}


@router.post("/stop-all", status_code=status.HTTP_200_OK)
def stop_all_camera_streams(_current_user=Depends(get_current_user)):
    stream_service.stop_all_streams()
    return {"success": True, "message": "All active camera streams stopped."}


@router.post("/{camera_id}/start", status_code=status.HTTP_200_OK)
def start_camera_stream(
    camera_id: int,
    req: Optional[StartStreamRequest] = None,
    _current_user=Depends(get_current_user),
):
    try:
        pipeline = stream_service.start_stream(
            camera_id=camera_id,
            camera_url=req.camera_url if req else None,
        )
        return {
            "success": True,
            "message": "Camera delivered a frame and the vision pipeline is running.",
            "camera_id": camera_id,
            "source_configured": True,
            "first_frame_received": pipeline.latest_frame is not None,
        }
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except RuntimeError as exc:
        logger.error("Stream startup configuration error for camera #%d: %s", camera_id, exc)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except Exception as exc:
        logger.exception("Failed to start camera #%d.", camera_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to start the camera pipeline. Check the backend logs and /model-status.",
        ) from exc


@router.post("/{camera_id}/stop", status_code=status.HTTP_200_OK)
def stop_camera_stream(camera_id: int, _current_user=Depends(get_current_user)):
    try:
        stream_service.stop_stream(camera_id)
        return {"success": True, "message": "Stream stopped.", "camera_id": camera_id}
    except Exception as exc:
        logger.exception("Failed to stop camera #%d.", camera_id)
        raise HTTPException(status_code=500, detail="Unable to stop this stream.") from exc


@router.post("/{camera_id}/feed-ticket", status_code=status.HTTP_200_OK)
def issue_feed_ticket(camera_id: int, current_user=Depends(get_current_user)):
    if not stream_service.is_streaming(camera_id):
        raise HTTPException(status_code=409, detail="This camera is not streaming. Connect the source first.")
    ticket = create_stream_feed_ticket(current_user["username"], camera_id)
    return {"ticket": ticket, "expires_in_seconds": 90}


@router.get("/{camera_id}/feed")
async def get_camera_feed(camera_id: int, ticket: str = Query(..., min_length=20)):
    if not verify_stream_feed_ticket(ticket, camera_id):
        raise HTTPException(status_code=401, detail="The live-feed ticket is invalid or expired. Reconnect the feed.")
    pipeline = stream_service.get_pipeline(camera_id)
    if not pipeline or not pipeline.is_running:
        raise HTTPException(status_code=404, detail="Camera stream is not running.")
    return StreamingResponse(
        pipeline.generate_mjpeg_frames(),
        media_type="multipart/x-mixed-replace; boundary=frame",
        headers={"Cache-Control": "no-store, no-cache, must-revalidate", "Pragma": "no-cache"},
    )
