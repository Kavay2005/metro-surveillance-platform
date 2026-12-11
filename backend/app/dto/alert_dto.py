from typing import Optional
from datetime import datetime
from pydantic import BaseModel

class AlertCreateRequest(BaseModel):
    alert_type: str
    severity: str = "medium"
    zone_id: Optional[int] = None
    camera_id: Optional[str] = None
    confidence: float = 1.0
    message: str
    clip_url: Optional[str] = None

class AlertAcknowledgeRequest(BaseModel):
    acknowledged_by: str = "Operator"

class AlertDto(BaseModel):
    id: int
    alert_type: str
    severity: str
    zone_id: Optional[int] = None
    camera_id: Optional[str] = None
    confidence: float = 1.0
    message: str
    clip_url: Optional[str] = None
    status: str = "active"
    acknowledged_by: Optional[str] = None
    acknowledged_at: Optional[datetime] = None
    timestamp: Optional[datetime] = None
