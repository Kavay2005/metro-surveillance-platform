import logging
from typing import Optional
from pydantic import BaseModel
from fastapi import APIRouter, HTTPException, Response, status
from fastapi.responses import StreamingResponse
from app.services.stream_service import stream_service

logger = logging.getLogger("metro_platform.stream_controller")

router = APIRouter(prefix="/streams", tags=["Streams"])

class StartStreamRequest(BaseModel):
    camera_url: Optional[str] = None

@router.post("/{camera_id}/start", status_code=status.HTTP_200_OK)
def start_camera_stream(camera_id: int, req: Optional[StartStreamRequest] = None):
    url_override = req.camera_url if req else None
    try:
        pipeline = stream_service.start_stream(camera_id=camera_id, camera_url=url_override)
        return {
            "success": True,
            "message": f"Camera stream #{camera_id} initialized and vision pipeline running",
            "camera_id": camera_id,
            "camera_url": pipeline.camera_url
        }
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        logger.error("Failed to start stream #%d: %s", camera_id, e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Unable to start stream: {str(e)}"
        )

@router.post("/{camera_id}/stop", status_code=status.HTTP_200_OK)
def stop_camera_stream(camera_id: int):
    try:
        stream_service.stop_stream(camera_id=camera_id)
        return {
            "success": True,
            "message": f"Stream #{camera_id} stopped. fall_tracks table reset.",
            "camera_id": camera_id
        }
    except Exception as e:
        logger.error("Failed to stop stream #%d: %s", camera_id, e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Unable to stop stream: {str(e)}"
        )

@router.get("/{camera_id}/feed")
async def get_camera_feed(camera_id: int, t: Optional[str] = None):
    """
    Returns live multipart MJPEG video stream with bounding boxes, Track IDs,
    pose skeletons, and industrial HUD overlay. Does not auto-start an idle stream.
    """
    pipeline = stream_service.get_pipeline(camera_id)
    if not pipeline or not pipeline.is_running:
        return Response(status_code=status.HTTP_404_NOT_FOUND)

    return StreamingResponse(
        pipeline.generate_mjpeg_frames(),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )
