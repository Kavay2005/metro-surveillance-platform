import cv2
import numpy as np
import logging
from typing import List, Tuple, Optional, Dict, Any

logger = logging.getLogger("metro_platform.camera_motion_compensator")

class CameraMotionCompensator:
    """
    Global Motion Compensation (GMC) and Camera Ego-Motion Estimator.
    Prevents false positive fall detections caused by camera rotation, pan/tilt slew, or shaking.
    """
    def __init__(
        self,
        rotation_threshold_deg: float = 1.5,
        stabilization_cooldown_frames: int = 5,
        max_features: int = 150
    ):
        self.rotation_threshold_deg = rotation_threshold_deg
        self.stabilization_cooldown_frames = stabilization_cooldown_frames
        self.max_features = max_features

        self._prev_gray: Optional[np.ndarray] = None
        self._prev_pts: Optional[np.ndarray] = None
        self._cooldown_counter = 0

        # Accumulated scene orientation angle in degrees
        self.scene_rotation_deg: float = 0.0
        self.is_camera_rotating: bool = False
        self.latest_delta_theta: float = 0.0

        # Multi-person tilt tracking: track_id -> previous torso angle
        self._prev_torso_angles: Dict[int, float] = {}

    def _create_background_mask(self, h: int, w: int, person_bboxes: List[Tuple[float, float, float, float]]) -> np.ndarray:
        """
        Creates a binary mask that excludes human bounding boxes so foreground person movements
        do not distort camera motion estimation.
        """
        mask = np.ones((h, w), dtype=np.uint8) * 255
        for bbox in person_bboxes:
            x1, y1, x2, y2 = map(int, bbox)
            x1 = max(0, x1 - 10)
            y1 = max(0, y1 - 10)
            x2 = min(w, x2 + 10)
            y2 = min(h, y2 + 10)
            cv2.rectangle(mask, (x1, y1), (x2, y2), 0, -1)
        return mask

    def process_frame(
        self,
        frame_bgr: np.ndarray,
        person_bboxes: Optional[List[Tuple[float, float, float, float]]] = None
    ) -> Tuple[bool, float, float]:
        """
        Processes current frame and estimates camera rotation relative to previous frame.
        Returns:
            (is_rotating: bool, delta_theta_deg: float, scene_rotation_deg: float)
        """
        h, w = frame_bgr.shape[:2]
        gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY)

        if self._prev_gray is None or self._prev_gray.shape != gray.shape:
            self._prev_gray = gray
            mask = self._create_background_mask(h, w, person_bboxes or [])
            self._prev_pts = cv2.goodFeaturesToTrack(
                gray, maxCorners=self.max_features, qualityLevel=0.01, minDistance=15, mask=mask
            )
            return False, 0.0, self.scene_rotation_deg

        mask = self._create_background_mask(h, w, person_bboxes or [])

        # Refresh tracking features if count drops
        if self._prev_pts is None or len(self._prev_pts) < 25:
            self._prev_pts = cv2.goodFeaturesToTrack(
                self._prev_gray, maxCorners=self.max_features, qualityLevel=0.01, minDistance=15, mask=mask
            )

        delta_theta = 0.0
        frame_rotating = False

        if self._prev_pts is not None and len(self._prev_pts) >= 10:
            next_pts, status, _ = cv2.calcOpticalFlowPyrLK(
                self._prev_gray, gray, self._prev_pts, None,
                winSize=(21, 21), maxLevel=3,
                criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 30, 0.01)
            )

            if next_pts is not None and status is not None:
                good_prev = self._prev_pts[status == 1]
                good_next = next_pts[status == 1]

                if len(good_prev) >= 8:
                    transform, inliers = cv2.estimateAffinePartial2D(
                        good_prev, good_next, method=cv2.RANSAC, ransacReprojThreshold=3.0
                    )
                    if transform is not None:
                        cos_val = transform[0, 0]
                        sin_val = transform[1, 0]
                        angle_rad = np.arctan2(sin_val, cos_val)
                        delta_theta = float(np.degrees(angle_rad))

                        # If rotation magnitude exceeds threshold, mark frame as rotating
                        if abs(delta_theta) >= self.rotation_threshold_deg:
                            frame_rotating = True
                            self._cooldown_counter = self.stabilization_cooldown_frames

                        # Accumulate scene rotation (bounded [-180, 180])
                        self.scene_rotation_deg = (self.scene_rotation_deg + delta_theta) % 360.0
                        if self.scene_rotation_deg > 180.0:
                            self.scene_rotation_deg -= 360.0

        # Apply cooldown window to ensure full stabilization after motion stops
        if self._cooldown_counter > 0:
            self.is_camera_rotating = True
            self._cooldown_counter -= 1
        else:
            self.is_camera_rotating = frame_rotating

        self.latest_delta_theta = delta_theta
        self._prev_gray = gray
        self._prev_pts = cv2.goodFeaturesToTrack(
            gray, maxCorners=self.max_features, qualityLevel=0.01, minDistance=15, mask=mask
        )

        return self.is_camera_rotating, delta_theta, self.scene_rotation_deg

    def check_multi_person_tilt_anomaly(self, current_torso_angles: Dict[int, float]) -> bool:
        """
        Detects if multiple people in frame suddenly tilt simultaneously in the same direction.
        Real human falls are independent events. Concurrent coherent tilt across >= 2 people
        indicates camera rotation or physical tilt slippage.
        """
        if len(current_torso_angles) < 2:
            self._prev_torso_angles = current_torso_angles
            return False

        deltas = []
        for t_id, angle in current_torso_angles.items():
            if t_id in self._prev_torso_angles:
                d = angle - self._prev_torso_angles[t_id]
                deltas.append(d)

        self._prev_torso_angles = current_torso_angles

        if len(deltas) >= 2:
            # Check if all deltas have same sign and magnitude > 8 degrees
            signs = [np.sign(d) for d in deltas if abs(d) > 8.0]
            if len(signs) >= 2 and all(s == signs[0] for s in signs):
                var = np.var([d for d in deltas if abs(d) > 8.0])
                if var < 30.0:
                    logger.warning("Simultaneous multi-person tilt detected (Var=%.1f). Flagging camera rotation.", var)
                    return True

        return False

    def reset(self):
        self._prev_gray = None
        self._prev_pts = None
        self._cooldown_counter = 0
        self.scene_rotation_deg = 0.0
        self.is_camera_rotating = False
        self._prev_torso_angles.clear()
