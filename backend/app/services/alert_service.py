import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from fastapi import Depends
from app.repositories.alert_repository import AlertRepository
from app.dto.alert_dto import AlertDto, AlertCreateRequest
from app.core.config import settings
from app.common.exceptions import NotFoundException

logger = logging.getLogger("metro_platform.alert_service")

class AlertService:
    def __init__(self, alert_repo: AlertRepository = Depends()):
        self.alert_repo = alert_repo
        self._last_alert_timestamps: Dict[str, datetime] = {}

    def should_debounce(self, camera_id: str, track_id: Optional[int] = None) -> bool:
        key = f"{camera_id}:{track_id if track_id is not None else 'general'}"
        now = datetime.now(timezone.utc)
        if key in self._last_alert_timestamps:
            delta = (now - self._last_alert_timestamps[key]).total_seconds()
            if delta < settings.ALERT_DEBOUNCE_SECONDS:
                logger.info(
                    "Alert debounced for %s (%.1fs elapsed < %ds cooldown)",
                    key, delta, settings.ALERT_DEBOUNCE_SECONDS
                )
                return True
        self._last_alert_timestamps[key] = now
        return False

    def get_alerts(self, limit: int = 100, status_filter: Optional[str] = None) -> List[AlertDto]:
        raw_alerts = self.alert_repo.find_all(limit=limit, status_filter=status_filter)
        return [AlertDto.model_validate(a) for a in raw_alerts]

    def get_alert_by_id(self, alert_id: int) -> AlertDto:
        raw_alert = self.alert_repo.find_by_id(alert_id)
        if not raw_alert:
            raise NotFoundException("Alert not found")
        return AlertDto.model_validate(raw_alert)

    def create_alert(
        self,
        alert_type: str,
        severity: str,
        message: str,
        zone_id: Optional[int] = None,
        camera_id: Optional[str] = None,
        confidence: float = 1.0,
        clip_url: Optional[str] = None,
        status: str = "active"
    ) -> AlertDto:
        raw_alert = self.alert_repo.create({
            "alert_type": alert_type,
            "severity": severity,
            "zone_id": zone_id,
            "camera_id": camera_id,
            "confidence": confidence,
            "message": message,
            "clip_url": clip_url,
            "status": status
        })
        return AlertDto.model_validate(raw_alert)

    def acknowledge_alert(self, alert_id: int, operator_name: str = "Operator") -> AlertDto:
        raw_alert = self.alert_repo.acknowledge(alert_id, operator_name)
        if not raw_alert:
            raise NotFoundException("Alert not found")
        return AlertDto.model_validate(raw_alert)
