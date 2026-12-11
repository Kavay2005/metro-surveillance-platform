from enum import Enum

class UserRole(str, Enum):
    ADMIN = "ADMIN"
    OPERATOR = "OPERATOR"
    VIEWER = "VIEWER"

class AlertSeverity(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"
    WARNING = "warning"
    INFO = "info"

class AlertType(str, Enum):
    FALL_DETECTED = "FALL_DETECTED"
    OVERCROWDING = "OVERCROWDING"
    ZONE_OVER_CAPACITY = "ZONE_OVER_CAPACITY"
    TRACK_INTRUSION = "TRACK_INTRUSION"
    SMOKE_DETECTED = "SMOKE_DETECTED"
    FIRE_DETECTED = "FIRE_DETECTED"

class AlertStatus(str, Enum):
    ACTIVE = "active"
    ACKNOWLEDGED = "acknowledged"
    RESOLVED = "resolved"

class ZoneDensity(str, Enum):
    NORMAL = "normal"
    WARNING = "warning"
    CRITICAL = "critical"

class CameraStatus(str, Enum):
    ONLINE = "online"
    OFFLINE = "offline"
    WARNING = "warning"
