from typing import Optional
from datetime import datetime
from pydantic import BaseModel

class ZoneCreateRequest(BaseModel):
    name: str
    code: str
    description: Optional[str] = None
    capacity: int = 100
    warning_threshold: int = 70
    critical_threshold: int = 90

class ZoneUpdateRequest(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    description: Optional[str] = None
    capacity: Optional[int] = None
    warning_threshold: Optional[int] = None
    critical_threshold: Optional[int] = None
    current_occupancy: Optional[int] = None
    density_level: Optional[str] = None

class ZoneDto(BaseModel):
    id: int
    name: str
    code: str
    description: Optional[str] = None
    capacity: int
    warning_threshold: int
    critical_threshold: int
    current_occupancy: int
    density_level: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

class ZoneOccupancyUpdate(BaseModel):
    current_occupancy: int
    density_level: Optional[str] = None
