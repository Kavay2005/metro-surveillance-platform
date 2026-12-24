from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, status
from app.services.alert_service import AlertService
from app.dto.alert_dto import AlertDto, AlertCreateRequest, AlertAcknowledgeRequest
from app.core.security_deps import get_current_user

router = APIRouter(prefix="/alerts", tags=["Alerts"], dependencies=[Depends(get_current_user)])

@router.get("", response_model=List[AlertDto], status_code=status.HTTP_200_OK)
def get_alerts(
    limit: int = Query(default=100, ge=1, le=500),
    status: Optional[str] = None,
    alert_service: AlertService = Depends()
):
    return alert_service.get_alerts(limit=limit, status_filter=status)

@router.get("/{alert_id}", response_model=AlertDto, status_code=status.HTTP_200_OK)
def get_alert(alert_id: int, alert_service: AlertService = Depends()):
    return alert_service.get_alert_by_id(alert_id)

@router.post("", response_model=AlertDto, status_code=status.HTTP_201_CREATED)
def create_alert(
    req: AlertCreateRequest,
    alert_service: AlertService = Depends(),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    return alert_service.create_alert(
        alert_type=req.alert_type,
        severity=req.severity,
        message=req.message,
        zone_id=req.zone_id,
        camera_id=req.camera_id,
        confidence=req.confidence,
        clip_url=req.clip_url
    )

@router.post("/{alert_id}/acknowledge", response_model=AlertDto, status_code=status.HTTP_200_OK)
def acknowledge_alert(
    alert_id: int,
    req: AlertAcknowledgeRequest,
    alert_service: AlertService = Depends(),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    operator = req.acknowledged_by or current_user.get("username", "Operator")
    return alert_service.acknowledge_alert(alert_id, operator)

@router.post("/{alert_id}/false-alarm", response_model=AlertDto, status_code=status.HTTP_200_OK)
def false_alarm_alert(
    alert_id: int,
    req: AlertAcknowledgeRequest,
    alert_service: AlertService = Depends(),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    operator = req.acknowledged_by or current_user.get("username", "Operator")
    return alert_service.acknowledge_alert(alert_id, operator)
