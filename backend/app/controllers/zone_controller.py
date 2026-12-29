from typing import List, Dict, Any
from fastapi import APIRouter, Depends, status
from app.services.zone_service import ZoneService
from app.dto.zone_dto import ZoneDto, ZoneCreateRequest, ZoneUpdateRequest, ZoneOccupancyUpdate
from app.core.security_deps import get_current_user

router = APIRouter(prefix="/zones", tags=["Zones"], dependencies=[Depends(get_current_user)])

@router.get("", response_model=List[ZoneDto], status_code=status.HTTP_200_OK)
def get_zones(zone_service: ZoneService = Depends()):
    return zone_service.get_all_zones()

@router.get("/{zone_id}", response_model=ZoneDto, status_code=status.HTTP_200_OK)
def get_zone(zone_id: int, zone_service: ZoneService = Depends()):
    return zone_service.get_zone_by_id(zone_id)

@router.post("", response_model=ZoneDto, status_code=status.HTTP_201_CREATED)
def create_zone(
    req: ZoneCreateRequest,
    zone_service: ZoneService = Depends(),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    return zone_service.create_zone(req)

@router.patch("/{zone_id}/occupancy", response_model=ZoneDto, status_code=status.HTTP_200_OK)
def update_occupancy(
    zone_id: int,
    req: ZoneOccupancyUpdate,
    zone_service: ZoneService = Depends(),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    return zone_service.update_occupancy(zone_id, req)

@router.put("/{zone_id}", response_model=ZoneDto, status_code=status.HTTP_200_OK)
@router.patch("/{zone_id}", response_model=ZoneDto, status_code=status.HTTP_200_OK)
@router.patch("/{zone_id}/thresholds", response_model=ZoneDto, status_code=status.HTTP_200_OK)
def update_zone(
    zone_id: int,
    req: ZoneUpdateRequest,
    zone_service: ZoneService = Depends(),
):
    return zone_service.update_zone(zone_id, req)
