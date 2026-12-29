import logging
from typing import List, Optional
from fastapi import Depends
from app.repositories.camera_repository import CameraRepository
from app.repositories.zone_repository import ZoneRepository
from app.dto.camera_dto import CameraDto, CameraCreateRequest, CameraUpdateRequest
from app.common.exceptions import NotFoundException, AlreadyExistException, BadRequestException
from app.services.stream_service import StreamService, stream_service

logger = logging.getLogger("metro_platform.camera_service")

class CameraService:
    def __init__(
        self,
        camera_repo: CameraRepository = Depends(),
        zone_repo: ZoneRepository = Depends(),
    ):
        self.camera_repo = camera_repo
        self.zone_repo = zone_repo

    def _resolve_zone_id(self, zone_id: Optional[int], zone_name: Optional[str]) -> Optional[int]:
        if zone_name is not None and zone_name.strip():
            zone = self.zone_repo.get_or_create_by_name(zone_name)
            return int(zone["id"])
        return zone_id

    def get_all_cameras(self) -> List[CameraDto]:
        raw_cams = self.camera_repo.find_all()
        return [CameraDto.model_validate(c) for c in raw_cams]

    def get_camera_by_id(self, camera_id: str) -> CameraDto:
        raw_cam = self.camera_repo.find_by_camera_id(camera_id)
        if not raw_cam and camera_id.isdigit():
            raw_cam = self.camera_repo.find_by_id(int(camera_id))
        if not raw_cam:
            raise NotFoundException(f"Camera {camera_id} not found")
        return CameraDto.model_validate(raw_cam)

    @staticmethod
    def _validate_optional_source(raw_url: str | None) -> str | None:
        if raw_url is None:
            return None
        cleaned = raw_url.strip()
        if not cleaned:
            return ""
        try:
            StreamService._validate_source(cleaned)
        except ValueError as exc:
            raise BadRequestException(str(exc)) from exc
        return cleaned

    def create_camera(self, req: CameraCreateRequest) -> CameraDto:
        if req.camera_id:
            existing = self.camera_repo.find_by_camera_id(req.camera_id)
            if existing:
                raise AlreadyExistException(f"Camera ID {req.camera_id} already exists")

        raw_url = req.camera_url if req.camera_url is not None else req.rtsp_url
        validated_url = self._validate_optional_source(raw_url)
        resolved_zone_id = self._resolve_zone_id(req.zone_id, req.zone_name) or 1

        raw_cam = self.camera_repo.create({
            "camera_id": req.camera_id,
            "name": req.name,
            "zone_id": resolved_zone_id,
            "camera_url": validated_url,
            "fps": req.fps,
            "status": "offline"
        })
        return CameraDto.model_validate(raw_cam)

    def update_camera(self, id: int, req: CameraUpdateRequest) -> CameraDto:
        existing = self.camera_repo.find_by_id(id)
        if not existing:
            raise NotFoundException(f"Camera #{id} not found")

        raw_url = req.camera_url if req.camera_url is not None else req.rtsp_url
        validated_url = self._validate_optional_source(raw_url)
        resolved_zone_id = self._resolve_zone_id(req.zone_id, req.zone_name)

        updated = self.camera_repo.update(id, {
            "name": req.name,
            "zone_id": resolved_zone_id,
            "camera_url": validated_url,
            "fps": req.fps,
            "status": req.status,
        })
        if not updated:
            raise NotFoundException(f"Camera #{id} not found")
        return CameraDto.model_validate(updated)

    def delete_camera(self, id: int) -> None:
        existing = self.camera_repo.find_by_id(id)
        if not existing:
            raise NotFoundException(f"Camera #{id} not found")
        try:
            stream_service.stop_stream(id)
        except Exception as exc:
            logger.warning("Failed to stop stream for deleted camera #%d: %s", id, exc)
        self.camera_repo.delete(id)
