from typing import Optional
from datetime import datetime
from pydantic import BaseModel

class CameraCreateRequest(BaseModel):
    camera_id: Optional[str] = None
    name: str
    zone_id: Optional[int] = 1
    zone_name: Optional[str] = None
    camera_url: Optional[str] = None
    rtsp_url: Optional[str] = None
    fps: float = 25.0

class CameraUpdateRequest(BaseModel):
    name: Optional[str] = None
    zone_id: Optional[int] = None
    zone_name: Optional[str] = None
    camera_url: Optional[str] = None
    rtsp_url: Optional[str] = None
    fps: Optional[float] = None
    status: Optional[str] = None

class CameraDto(BaseModel):
    id: int
    camera_id: Optional[str] = None
    name: str
    camera_url: Optional[str] = None
    zone_id: Optional[int] = None
    zone_name: Optional[str] = None
    rtsp_url: Optional[str] = None
    source_configured: bool = False
    masked_source: Optional[str] = None
    is_streaming: int = 0
    fps: float = 25.0
    status: str = "online"
    last_frame_time: Optional[datetime] = None
    created_at: Optional[datetime] = None
