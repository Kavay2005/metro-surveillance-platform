import logging
from typing import Tuple

logger = logging.getLogger("metro_platform.crowd_counter")

class CrowdCounter:
    def __init__(self, default_area_sq_meters: float = 50.0):
        self.default_area_sq_meters = default_area_sq_meters

    def calculate_density(
        self,
        person_count: int,
        area_sq_meters: float = 50.0
    ) -> Tuple[float, str]:
        """
        Calculates density in persons per square meter and returns (density_value, density_level).
        Levels: LOW, MODERATE, HIGH, CRITICAL.
        """
        area = max(1.0, area_sq_meters or self.default_area_sq_meters)
        density_value = round(person_count / area, 2)

        if density_value >= 2.8:
            density_level = "CRITICAL"
        elif density_value >= 1.8:
            density_level = "HIGH"
        elif density_value >= 0.8:
            density_level = "MODERATE"
        else:
            density_level = "LOW"

        return density_value, density_level
