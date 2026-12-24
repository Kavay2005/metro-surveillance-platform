from typing import List, Dict, Any, Optional
from fastapi import APIRouter, Depends, Query, status
from app.services.metric_service import MetricService
from app.dto.metric_dto import MetricDto, MetricCreateRequest, PlatformMetricsSummaryDto
from app.core.security_deps import get_current_user

router = APIRouter(prefix="/metrics", tags=["Metrics"], dependencies=[Depends(get_current_user)])

@router.get("/summary", response_model=PlatformMetricsSummaryDto, status_code=status.HTTP_200_OK)
def get_metrics_summary(metric_service: MetricService = Depends()):
    return metric_service.get_platform_metrics()

@router.get("", response_model=List[MetricDto], status_code=status.HTTP_200_OK)
def get_metrics(
    limit: int = Query(default=100, ge=1, le=500),
    metric_service: MetricService = Depends()
):
    return metric_service.get_recent_metrics(limit=limit)

@router.get("/history", response_model=List[MetricDto], status_code=status.HTTP_200_OK)
def get_metrics_history(
    zone_id: Optional[int] = None,
    limit: int = Query(default=100, ge=1, le=500),
    metric_service: MetricService = Depends()
):
    if zone_id:
        return metric_service.get_metrics_by_zone(zone_id, limit=limit)
    return metric_service.get_recent_metrics(limit=limit)

@router.get("/zone/{zone_id}", response_model=List[MetricDto], status_code=status.HTTP_200_OK)
def get_zone_metrics(
    zone_id: int,
    limit: int = Query(default=50, ge=1, le=200),
    metric_service: MetricService = Depends()
):
    return metric_service.get_metrics_by_zone(zone_id, limit=limit)

@router.post("", response_model=MetricDto, status_code=status.HTTP_201_CREATED)
def record_metric(
    req: MetricCreateRequest,
    metric_service: MetricService = Depends(),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    return metric_service.record_metric(
        zone_id=req.zone_id,
        raw_occupancy=req.occupancy,
        entries=req.entries,
        exits=req.exits
    )
