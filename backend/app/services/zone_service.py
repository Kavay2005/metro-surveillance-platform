import logging
from typing import List, Optional
from fastapi import Depends
from app.repositories.zone_repository import ZoneRepository
from app.dto.zone_dto import ZoneDto, ZoneCreateRequest, ZoneUpdateRequest, ZoneOccupancyUpdate
from app.common.exceptions import NotFoundException, AlreadyExistException

logger = logging.getLogger("metro_platform.zone_service")

class ZoneService:
    def __init__(self, zone_repo: ZoneRepository = Depends()):
        self.zone_repo = zone_repo

    def get_all_zones(self) -> List[ZoneDto]:
        raw_zones = self.zone_repo.find_all()
        from app.services.stream_service import stream_service
        enriched = []
        for z in raw_zones:
            z_dict = dict(z)
            pipe = stream_service.get_pipeline(z_dict["id"])
            if pipe and pipe.is_running:
                z_dict["current_occupancy"] = pipe.person_count
                z_dict["density_level"] = pipe.density_level.lower()
            enriched.append(ZoneDto.model_validate(z_dict))
        return enriched

    def get_zone_by_id(self, zone_id: int) -> ZoneDto:
        raw_zone = self.zone_repo.find_by_id(zone_id)
        if not raw_zone:
            raise NotFoundException(f"Zone with id {zone_id} not found")
        z_dict = dict(raw_zone)
        from app.services.stream_service import stream_service
        pipe = stream_service.get_pipeline(zone_id)
        if pipe and pipe.is_running:
            z_dict["current_occupancy"] = pipe.person_count
            z_dict["density_level"] = pipe.density_level.lower()
        return ZoneDto.model_validate(z_dict)

    def create_zone(self, req: ZoneCreateRequest) -> ZoneDto:
        existing = self.zone_repo.find_by_code(req.code)
        if existing:
            raise AlreadyExistException(f"Zone code {req.code} already exists")

        raw_zone = self.zone_repo.create({
            "name": req.name,
            "code": req.code,
            "description": req.description,
            "capacity": req.capacity,
            "warning_threshold": req.warning_threshold,
            "critical_threshold": req.critical_threshold,
            "current_occupancy": 0,
            "density_level": "normal"
        })
        return ZoneDto.model_validate(raw_zone)

    def update_occupancy(self, zone_id: int, req: ZoneOccupancyUpdate) -> ZoneDto:
        zone = self.zone_repo.find_by_id(zone_id)
        if not zone:
            raise NotFoundException(f"Zone with id {zone_id} not found")

        density = req.density_level or ("critical" if req.current_occupancy >= zone["critical_threshold"] else ("warning" if req.current_occupancy >= zone["warning_threshold"] else "normal"))
        updated = self.zone_repo.update_occupancy(zone_id, req.current_occupancy, density)
        return ZoneDto.model_validate(updated)

    def update_zone(self, zone_id: int, req: ZoneUpdateRequest) -> ZoneDto:
        zone = self.zone_repo.find_by_id(zone_id)
        if not zone:
            raise NotFoundException(f"Zone with id {zone_id} not found")
        updated = self.zone_repo.update(zone_id, req.model_dump(exclude_none=True))
        return ZoneDto.model_validate(updated)
