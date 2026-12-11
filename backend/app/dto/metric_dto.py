from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel

class MetricCreateRequest(BaseModel):
    zone_id: int
    occupancy: int
    entries: int = 0
    exits: int = 0
    density_level: str = "normal"

class MetricDto(BaseModel):
    id: int
    zone_id: int
    occupancy: int
    entries: int = 0
    exits: int = 0
    density_level: str = "normal"
    timestamp: Optional[datetime] = None

class PlatformMetricsSummaryDto(BaseModel):
    total_occupancy: int
    average_density_pct: float
    active_alerts_count: int
    critical_alerts_count: int
    active_cameras_count: int
    total_cameras_count: int
    zones_at_risk_count: int
    network_latency_ms: float
    system_status: str
    total_entries_today: Optional[int] = 0
    total_exits_today: Optional[int] = 0
    net_flow: Optional[int] = 0
    system_uptime: Optional[float] = 99.98
    last_incident_time: Optional[str] = None
