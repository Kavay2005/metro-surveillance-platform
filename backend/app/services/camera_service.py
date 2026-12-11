import logging
from typing import List, Optional
from fastapi import Depends
from app.repositories.camera_repository import CameraRepository
from app.dto.camera_dto import CameraDto, CameraCreateRequest
from app.common.exceptions import NotFoundException, AlreadyExistException

logger = logging.getLogger("metro_platform.camera_service")

class CameraService:
    def __init__(self, camera_repo: CameraRepository = Depends()):
        self.camera_repo = camera_repo

    def get_all_cameras(self) -> List[CameraDto]:
        raw_cams = self.camera_repo.find_all()
        return [CameraDto.model_validate(c) for c in raw_cams]

    def get_camera_by_id(self, camera_id: str) -> CameraDto:
        raw_cam = self.camera_repo.find_by_camera_id(camera_id)
        if not raw_cam:
            raise NotFoundException(f"Camera {camera_id} not found")
        return CameraDto.model_validate(raw_cam)

    def create_camera(self, req: CameraCreateRequest) -> CameraDto:
        existing = self.camera_repo.find_by_camera_id(req.camera_id)
        if existing:
            raise AlreadyExistException(f"Camera ID {req.camera_id} already exists")

        raw_cam = self.camera_repo.create({
            "camera_id": req.camera_id,
            "name": req.name,
            "zone_id": req.zone_id,
            "rtsp_url": req.rtsp_url,
            "fps": req.fps,
            "status": "online"
        })
        return CameraDto.model_validate(raw_cam)
