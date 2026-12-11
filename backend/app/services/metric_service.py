import logging
from typing import Dict, List, Optional
from fastapi import Depends
from app.repositories.metric_repository import MetricRepository
from app.repositories.zone_repository import ZoneRepository
from app.repositories.alert_repository import AlertRepository
from app.repositories.camera_repository import CameraRepository
from app.dto.metric_dto import MetricDto, PlatformMetricsSummaryDto
from app.core.config import settings

logger = logging.getLogger("metro_platform.metric_service")

class MetricService:
    def __init__(
        self,
        metric_repo: MetricRepository = Depends(),
        zone_repo: ZoneRepository = Depends(),
        alert_repo: AlertRepository = Depends(),
        camera_repo: CameraRepository = Depends()
    ):
        self.metric_repo = metric_repo
        self.zone_repo = zone_repo
        self.alert_repo = alert_repo
        self.camera_repo = camera_repo
        self._smoothed_occupancy: Dict[int, float] = {}

    def smooth_occupancy(self, zone_id: int, raw_occupancy: int) -> int:
        alpha = settings.OCCUPANCY_SMOOTHING_ALPHA
        if zone_id not in self._smoothed_occupancy:
            self._smoothed_occupancy[zone_id] = float(raw_occupancy)
        else:
            prev = self._smoothed_occupancy[zone_id]
            self._smoothed_occupancy[zone_id] = (alpha * raw_occupancy) + ((1 - alpha) * prev)
        return int(round(self._smoothed_occupancy[zone_id]))

    def classify_density(self, occupancy: int, capacity: int) -> str:
        if capacity <= 0:
            return "normal"
        ratio = occupancy / capacity
        if ratio >= settings.CRITICAL_THRESHOLD_RATIO:
            return "critical"
        elif ratio >= settings.WARNING_THRESHOLD_RATIO:
            return "warning"
        return "normal"

    def record_metric(
        self,
        zone_id: int,
        raw_occupancy: int,
        entries: int = 0,
        exits: int = 0
    ) -> MetricDto:
        smoothed = self.smooth_occupancy(zone_id, raw_occupancy)
        zone = self.zone_repo.find_by_id(zone_id)
        density_level = "normal"
        if zone:
            capacity = zone.get("capacity", 100)
            density_level = self.classify_density(smoothed, capacity)
            self.zone_repo.update_occupancy(zone_id, smoothed, density_level)

        raw_metric = self.metric_repo.create({
            "zone_id": zone_id,
            "occupancy": smoothed,
            "entries": entries,
            "exits": exits,
            "density_level": density_level
        })
        return MetricDto.model_validate(raw_metric)

    def get_platform_metrics(self) -> PlatformMetricsSummaryDto:
        zones = self.zone_repo.find_all()
        from app.services.stream_service import stream_service
        enriched_zones = []
        for z in zones:
            zd = dict(z)
            pipe = stream_service.get_pipeline(zd["id"])
            if pipe and pipe.is_running:
                zd["current_occupancy"] = pipe.person_count
                zd["density_level"] = pipe.density_level.lower()
            enriched_zones.append(zd)

        total_occupancy = sum(z.get("current_occupancy", 0) for z in enriched_zones)
        total_capacity = sum(z.get("capacity", 100) for z in enriched_zones)
        avg_density = (total_occupancy / total_capacity * 100.0) if total_capacity > 0 else 0.0

        active_alerts = self.alert_repo.count_active()
        critical_alerts = self.alert_repo.count_critical_active()
        system_status = "CRITICAL" if critical_alerts > 0 else ("WARNING" if active_alerts > 0 else "NORMAL")

        active_cameras = self.camera_repo.count_active()
        total_cameras = self.camera_repo.count()

        zones_at_risk = sum(1 for z in enriched_zones if z.get("density_level") in ("warning", "critical"))

        footfall = self.metric_repo.get_footfall_totals()
        last_incident = self.alert_repo.get_last_incident_time()

        return PlatformMetricsSummaryDto(
            total_occupancy=total_occupancy,
            average_density_pct=round(avg_density, 1),
            active_alerts_count=active_alerts,
            critical_alerts_count=critical_alerts,
            active_cameras_count=active_cameras,
            total_cameras_count=total_cameras,
            zones_at_risk_count=zones_at_risk,
            network_latency_ms=18.4,
            system_status=system_status,
            total_entries_today=footfall["total_entries"],
            total_exits_today=footfall["total_exits"],
            net_flow=footfall["total_entries"] - footfall["total_exits"],
            system_uptime=99.98,
            last_incident_time=last_incident
        )

    def get_metrics_by_zone(self, zone_id: int, limit: int = 50) -> List[MetricDto]:
        raw_list = self.metric_repo.find_by_zone_id(zone_id, limit=limit)
        return [MetricDto.model_validate(m) for m in raw_list]

    def get_recent_metrics(self, limit: int = 100) -> List[MetricDto]:
        raw_list = self.metric_repo.find_all(limit=limit)
        return [MetricDto.model_validate(m) for m in raw_list]
