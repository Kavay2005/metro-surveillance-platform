from typing import List, Dict, Any
from fastapi import APIRouter, Depends, status
from app.services.camera_service import CameraService
from app.dto.camera_dto import CameraDto, CameraCreateRequest, CameraUpdateRequest
from app.core.security_deps import get_current_user

router = APIRouter(prefix="/cameras", tags=["Cameras"], dependencies=[Depends(get_current_user)])

@router.get("", response_model=List[CameraDto], status_code=status.HTTP_200_OK)
def get_cameras(camera_service: CameraService = Depends()):
    return camera_service.get_all_cameras()

@router.get("/{camera_id}", response_model=CameraDto, status_code=status.HTTP_200_OK)
def get_camera(camera_id: str, camera_service: CameraService = Depends()):
    return camera_service.get_camera_by_id(camera_id)

@router.post("", response_model=CameraDto, status_code=status.HTTP_201_CREATED)
def create_camera(
    req: CameraCreateRequest,
    camera_service: CameraService = Depends(),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    return camera_service.create_camera(req)

@router.put("/{camera_id}", response_model=CameraDto, status_code=status.HTTP_200_OK)
@router.patch("/{camera_id}", response_model=CameraDto, status_code=status.HTTP_200_OK)
def update_camera(
    camera_id: int,
    req: CameraUpdateRequest,
    camera_service: CameraService = Depends(),
):
    return camera_service.update_camera(camera_id, req)

@router.delete("/{camera_id}", status_code=status.HTTP_200_OK)
def delete_camera(
    camera_id: int,
    camera_service: CameraService = Depends(),
):
    camera_service.delete_camera(camera_id)
    return {"success": True, "deleted_id": camera_id}
