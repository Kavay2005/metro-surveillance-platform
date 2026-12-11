import math
import logging
from typing import Dict, List, Optional, Tuple, Any

logger = logging.getLogger("metro_platform.fall_detector")

class FallDetector:
    def __init__(self, aspect_ratio_threshold: float = 1.25, min_consecutive_frames: int = 4):
        self.aspect_ratio_threshold = aspect_ratio_threshold
        self.min_consecutive_frames = min_consecutive_frames
        self._fall_streaks: Dict[int, int] = {} # track_id -> consecutive fall frames

    def classify_person_fall(
        self,
        track_id: int,
        bbox: Tuple[float, float, float, float], # x1, y1, x2, y2
        keypoints: Optional[Any] = None, # (17, 2) or (17, 3) numpy array
        camera_rotating: bool = False,
        scene_rotation_deg: float = 0.0
    ) -> Tuple[str, float]:
        """
        Evaluates bounding box aspect ratio and pose keypoint geometry.
        Incorporates camera rotation compensation (GMC) and rotation veto gating.
        Returns (status: 'NOT_FALL' | 'FALL', confidence: float).
        """
        # Worldwide Standard Rule: Veto fall classification during active camera rotation/movement
        if camera_rotating:
            # Hold/decay streak and return NOT_FALL immediately
            current_streak = max(0, self._fall_streaks.get(track_id, 0) - 1)
            self._fall_streaks[track_id] = current_streak
            return "NOT_FALL", 0.0

        x1, y1, x2, y2 = bbox
        raw_width = max(1.0, x2 - x1)
        raw_height = max(1.0, y2 - y1)

        # Gravity-aligned aspect ratio (project dimensions onto scene gravity vector)
        rad = math.radians(scene_rotation_deg)
        cos_r = abs(math.cos(rad))
        sin_r = abs(math.sin(rad))
        aligned_width = (raw_width * cos_r) + (raw_height * sin_r)
        aligned_height = (raw_width * sin_r) + (raw_height * cos_r)
        aspect_ratio = aligned_width / max(1.0, aligned_height)

        fall_evidence = 0.0
        signals_tested = 0

        # Signal 1: Aspect Ratio relative to physical gravity
        signals_tested += 1
        if aspect_ratio >= self.aspect_ratio_threshold:
            # High aspect ratio is strong indicator of horizontal posture
            fall_evidence += min(1.0, (aspect_ratio / self.aspect_ratio_threshold) * 0.6)
        elif aspect_ratio >= 1.0:
            fall_evidence += 0.35

        # Signal 2: Pose Keypoints Geometry vs Gravity Vector
        if keypoints is not None and len(keypoints) >= 17:
            signals_tested += 1
            try:
                # Keypoints index:
                # 5: left_shoulder, 6: right_shoulder, 11: left_hip, 12: right_hip
                ls = keypoints[5]
                rs = keypoints[6]
                lh = keypoints[11]
                rh = keypoints[12]

                ls_conf = ls[2] if len(ls) > 2 else 1.0
                rs_conf = rs[2] if len(rs) > 2 else 1.0
                lh_conf = lh[2] if len(lh) > 2 else 1.0
                rh_conf = rh[2] if len(rh) > 2 else 1.0

                if (ls_conf > 0.3 or rs_conf > 0.3) and (lh_conf > 0.3 or rh_conf > 0.3):
                    mid_shoulder_x = (ls[0] + rs[0]) / 2.0
                    mid_shoulder_y = (ls[1] + rs[1]) / 2.0
                    mid_hip_x = (lh[0] + rh[0]) / 2.0
                    mid_hip_y = (lh[1] + rh[1]) / 2.0

                    # Spine vector from hip to shoulder
                    vx = mid_shoulder_x - mid_hip_x
                    vy = mid_shoulder_y - mid_hip_y
                    v_mag = max(1.0, math.hypot(vx, vy))

                    # True gravity vertical unit vector pointing upwards (-g)
                    # When scene_rotation_deg == 0: pointing up is [0, -1]
                    # Rotated by scene_rotation_deg:
                    gx = math.sin(rad)
                    gy = -math.cos(rad)

                    # Cosine of angle between spine vector and gravity vertical
                    cos_spine_gravity = abs((vx * gx + vy * gy) / v_mag)
                    spine_gravity_deg = math.degrees(math.acos(min(1.0, max(0.0, cos_spine_gravity))))

                    # Standing upright: angle with vertical is close to 0 deg
                    # Fallen/recumbent: angle with vertical exceeds 55-60 deg (horizontal)
                    if spine_gravity_deg > 60.0:
                        fall_evidence += 0.55
                    elif spine_gravity_deg > 45.0:
                        fall_evidence += 0.30
            except Exception as e:
                logger.debug("Error processing keypoints: %s", e)

        confidence = min(0.99, max(0.1, fall_evidence))
        is_fall_candidate = (confidence >= 0.50) or (aspect_ratio >= self.aspect_ratio_threshold)

        # Apply consecutive frame streak debounce
        current_streak = self._fall_streaks.get(track_id, 0)
        if is_fall_candidate:
            current_streak += 1
            self._fall_streaks[track_id] = current_streak
        else:
            current_streak = max(0, current_streak - 1)
            self._fall_streaks[track_id] = current_streak

        if current_streak >= self.min_consecutive_frames:
            return "FALL", confidence
        return "NOT_FALL", 1.0 - confidence

    def reset_track(self, track_id: int):
        self._fall_streaks.pop(track_id, None)

    def reset_all(self):
        self._fall_streaks.clear()
