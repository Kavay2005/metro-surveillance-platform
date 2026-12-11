from typing import Optional
from datetime import datetime
from pydantic import BaseModel

class CameraCreateRequest(BaseModel):
    camera_id: str
    name: str
    zone_id: Optional[int] = None
    rtsp_url: Optional[str] = None
    fps: float = 25.0

class CameraUpdateRequest(BaseModel):
    name: Optional[str] = None
    zone_id: Optional[int] = None
    rtsp_url: Optional[str] = None
    fps: Optional[float] = None
    status: Optional[str] = None

class CameraDto(BaseModel):
    id: int
    camera_id: Optional[str] = None
    name: str
    camera_url: Optional[str] = None
    zone_id: Optional[int] = None
    rtsp_url: Optional[str] = None
    is_streaming: int = 0
    fps: float = 25.0
    status: str = "online"
    last_frame_time: Optional[datetime] = None
    created_at: Optional[datetime] = None
