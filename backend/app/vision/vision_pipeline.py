import os
import gc
import ssl
import time
import asyncio
import math
import base64
import urllib.error
import urllib.parse
import urllib.request
import certifi
import cv2
import numpy as np
import threading
import logging
from typing import Optional, Dict, List, Tuple, Any
from datetime import datetime, timezone

from app.core.config import settings
from app.core.database import get_db_connection
from app.repositories.telemetry_repository import TelemetryRepository
from app.repositories.alert_repository import AlertRepository
from app.vision.fall_detector import FallDetector
from app.vision.crowd_counter import CrowdCounter
from app.vision.camera_motion_compensator import CameraMotionCompensator

logger = logging.getLogger("metro_platform.vision_pipeline")

def compute_iou(box1: Tuple[float, float, float, float], box2: Tuple[float, float, float, float]) -> float:
    """Computes Intersection over Union between two bounding boxes (x1, y1, x2, y2)."""
    x1 = max(box1[0], box2[0])
    y1 = max(box1[1], box2[1])
    x2 = min(box1[2], box2[2])
    y2 = min(box1[3], box2[3])

    inter_w = max(0.0, x2 - x1)
    inter_h = max(0.0, y2 - y1)
    inter_area = inter_w * inter_h

    area1 = max(1.0, (box1[2] - box1[0]) * (box1[3] - box1[1]))
    area2 = max(1.0, (box2[2] - box2[0]) * (box2[3] - box2[1]))
    union_area = area1 + area2 - inter_area
    return inter_area / max(1.0, union_area)


class SimpleIoUTracker:
    """Lightweight IoU multi-object tracker (zero PyTorch overhead)."""

    def __init__(self, iou_threshold: float = 0.3, max_age: int = 15):
        self.iou_threshold = iou_threshold
        self.max_age = max_age
        self.next_id = 1
        self.tracks: Dict[int, Dict[str, Any]] = {}

    def reset(self):
        self.next_id = 1
        self.tracks.clear()

    def update(self, detections: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        matched_tracks = set()
        results: List[Dict[str, Any]] = []

        for det in detections:
            best_tid = None
            best_iou = self.iou_threshold
            for tid, tinfo in self.tracks.items():
                if tid in matched_tracks:
                    continue
                iou = compute_iou(det["bbox"], tinfo["bbox"])
                if iou > best_iou:
                    best_iou = iou
                    best_tid = tid

            if best_tid is not None:
                matched_tracks.add(best_tid)
                self.tracks[best_tid]["bbox"] = det["bbox"]
                self.tracks[best_tid]["age"] = 0
                tid = best_tid
            else:
                tid = self.next_id
                self.next_id += 1
                self.tracks[tid] = {"bbox": det["bbox"], "age": 0}
                matched_tracks.add(tid)

            item = dict(det)
            item["track_id"] = tid
            results.append(item)

        stale = []
        for tid, tinfo in self.tracks.items():
            if tid not in matched_tracks:
                tinfo["age"] += 1
                if tinfo["age"] > self.max_age:
                    stale.append(tid)
        for tid in stale:
            del self.tracks[tid]

        return results

class VisionPipeline:
    def __init__(
        self,
        camera_id: int,
        camera_url: str,
        zone_id: int = 1,
        area_sq_meters: float = 50.0,
        preloaded_models: Optional[Dict[str, Any]] = None,
    ):
        self.camera_id = camera_id
        self.camera_url = camera_url
        self.zone_id = zone_id
        self.area_sq_meters = area_sq_meters
        self._preloaded_models = preloaded_models

        self.fall_detector = FallDetector(
            aspect_ratio_threshold=settings.ml_fall_aspect_ratio_threshold,
            min_consecutive_frames=settings.FALL_CONFIRMATION_FRAMES
        )
        self.crowd_counter = CrowdCounter(default_area_sq_meters=area_sq_meters)
        self.camera_motion_compensator = CameraMotionCompensator()
        self.tracker = SimpleIoUTracker()

        # State flags
        self.is_running = False
        self.latest_frame: Optional[Any] = None
        self.latest_annotated_frame: Optional[bytes] = None
        self.last_error: Optional[str] = None
        self._frame_lock = threading.Lock()
        self._capture_thread: Optional[threading.Thread] = None
        self._inference_thread: Optional[threading.Thread] = None

        # Telemetry metrics
        self.person_count = 0
        self.head_count = 0
        self.density_value = 0.0
        self.density_level = "LOW"
        self.fall_count = 0
        self.alerts_sent_total = 0
        self.fps = 0.0
        self.latest_evaluations: List[Dict[str, Any]] = []
        self.latest_head_boxes: List[List[float]] = []

        # Sync timer
        self.last_sync_time = 0.0
        self.sync_interval = settings.ml_db_sync_interval_seconds

        # Models
        self._init_models()

    def _init_models(self):
        if (
            not self._preloaded_models
            or self._preloaded_models.get("crowd_detection") is None
            or self._preloaded_models.get("fall_pose") is None
        ):
            raise RuntimeError("Startup models not loaded into VisionPipeline")

        self.crowd_model = self._preloaded_models["crowd_detection"]
        self.pose_model = self._preloaded_models["fall_pose"]

        # Resolve tracker path
        base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
        abs_tracker = os.path.join(base_dir, settings.ml_tracker_config_path)
        self.tracker_config = abs_tracker if os.path.exists(abs_tracker) else "bytetrack.yaml"

    def start(self):
        if self.is_running:
            return
        self.is_running = True

        # Start background frame grabber thread (Zero-Lag)
        self._capture_thread = threading.Thread(target=self._grab_frames_loop, daemon=True)
        self._capture_thread.start()

        # Start background inference loop
        self._inference_thread = threading.Thread(target=self._inference_loop, daemon=True)
        self._inference_thread.start()
        logger.info("VisionPipeline capture and inference threads started for camera #%s.", self.camera_id)

    def wait_for_first_frame(self, timeout_seconds: float = 25.0) -> bool:
        """Wait until the camera source has supplied a decodable frame."""
        deadline = time.monotonic() + max(1.0, float(timeout_seconds))
        while self.is_running and time.monotonic() < deadline:
            with self._frame_lock:
                if self.latest_frame is not None:
                    return True
            time.sleep(0.1)
        with self._frame_lock:
            return self.latest_frame is not None

    def stop(self):
        self.is_running = False
        if self._capture_thread and self._capture_thread.is_alive():
            self._capture_thread.join(timeout=2.0)
        if self._inference_thread and self._inference_thread.is_alive():
            self._inference_thread.join(timeout=2.0)

        # Clear ephemeral active tracks from database
        try:
            with get_db_connection() as conn:
                repo = TelemetryRepository(conn.cursor())
                repo.clear_fall_tracks_by_camera(self.camera_id)
                # Update camera streaming state
                cur = conn.cursor()
                cur.execute("UPDATE cameras SET is_streaming = 0 WHERE id = ?", (self.camera_id,))
        except Exception as e:
            logger.error("Error cleaning fall tracks on stop: %s", e)

        self.fall_detector.reset_all()
        self.tracker.reset()
        gc.collect()
        logger.info("VisionPipeline stopped for camera %s", self.camera_id)

    @staticmethod
    def _letterbox(frame: np.ndarray, new_size: int = 640) -> Tuple[np.ndarray, float, float, float]:
        """Resizes and pads a BGR frame to [1, 3, new_size, new_size] RGB float32 tensor."""
        h, w = frame.shape[:2]
        r = min(new_size / float(h), new_size / float(w))
        new_unpad_w = int(round(w * r))
        new_unpad_h = int(round(h * r))
        dw = (new_size - new_unpad_w) / 2.0
        dh = (new_size - new_unpad_h) / 2.0

        resized = cv2.resize(frame, (new_unpad_w, new_unpad_h), interpolation=cv2.INTER_LINEAR)
        top = int(round(dh - 0.1))
        bottom = int(round(dh + 0.1))
        left = int(round(dw - 0.1))
        right = int(round(dw + 0.1))
        padded = cv2.copyMakeBorder(resized, top, bottom, left, right, cv2.BORDER_CONSTANT, value=(114, 114, 114))

        rgb = cv2.cvtColor(padded, cv2.COLOR_BGR2RGB)
        tensor = np.ascontiguousarray(rgb.transpose(2, 0, 1), dtype=np.float32) / 255.0
        return tensor[np.newaxis, ...], r, dw, dh

    def _infer_pose(
        self,
        tensor: np.ndarray,
        ratio: float,
        dw: float,
        dh: float,
        orig_shape: Tuple[int, int],
        conf_thresh: float,
    ) -> List[Dict[str, Any]]:
        """Runs YOLO11n-pose ONNX inference ([1, 33, 8400]) and decodes boxes, classes, and 9 keypoints."""
        input_name = self.pose_model.get_inputs()[0].name
        outputs = self.pose_model.run(None, {input_name: tensor})
        preds = outputs[0][0].T  # (8400, 33)

        class_scores = preds[:, 4:6]
        cls_ids = np.argmax(class_scores, axis=1)
        scores = class_scores[np.arange(len(preds)), cls_ids]
        mask = scores >= conf_thresh
        if not np.any(mask):
            return []

        preds = preds[mask]
        scores = scores[mask]
        cls_ids = cls_ids[mask]

        cx, cy, bw, bh = preds[:, 0], preds[:, 1], preds[:, 2], preds[:, 3]
        x1 = (cx - bw / 2.0 - dw) / ratio
        y1 = (cy - bh / 2.0 - dh) / ratio
        x2 = (cx + bw / 2.0 - dw) / ratio
        y2 = (cy + bh / 2.0 - dh) / ratio

        h_orig, w_orig = orig_shape
        boxes_xywh = np.stack([x1, y1, x2 - x1, y2 - y1], axis=1).tolist()
        indices = cv2.dnn.NMSBoxes(boxes_xywh, scores.tolist(), conf_thresh, 0.45)
        if len(indices) == 0:
            return []

        detections: List[Dict[str, Any]] = []
        for i in np.array(indices).flatten():
            bx1 = float(max(0.0, min(w_orig, x1[i])))
            by1 = float(max(0.0, min(h_orig, y1[i])))
            bx2 = float(max(0.0, min(w_orig, x2[i])))
            by2 = float(max(0.0, min(h_orig, y2[i])))

            raw_kpts = preds[i, 6:].reshape(-1, 3).copy()
            raw_kpts[:, 0] = (raw_kpts[:, 0] - dw) / ratio
            raw_kpts[:, 1] = (raw_kpts[:, 1] - dh) / ratio

            detections.append({
                "bbox": (bx1, by1, bx2, by2),
                "conf": float(scores[i]),
                "keypoints": raw_kpts,
                "is_fall": (int(cls_ids[i]) == 0),
            })
        return detections

    def _infer_crowd(
        self,
        tensor: np.ndarray,
        ratio: float,
        dw: float,
        dh: float,
        orig_shape: Tuple[int, int],
        conf_thresh: float,
    ) -> List[List[float]]:
        """Runs YOLOv10n end2end Crowd ONNX inference ([1, 300, 6]) and decodes head boxes."""
        input_name = self.crowd_model.get_inputs()[0].name
        outputs = self.crowd_model.run(None, {input_name: tensor})
        preds = outputs[0][0]  # (300, 6): x1, y1, x2, y2, score, class_id
        h_orig, w_orig = orig_shape
        head_boxes: List[List[float]] = []
        for row in preds:
            if float(row[4]) < conf_thresh:
                continue
            bx1 = float(max(0.0, min(w_orig, (row[0] - dw) / ratio)))
            by1 = float(max(0.0, min(h_orig, (row[1] - dh) / ratio)))
            bx2 = float(max(0.0, min(w_orig, (row[2] - dw) / ratio)))
            by2 = float(max(0.0, min(h_orig, (row[3] - dh) / ratio)))
            head_boxes.append([bx1, by1, bx2, by2])
        return head_boxes

    @staticmethod
    def _downscale_frame(frame: np.ndarray, max_width: int = 640) -> np.ndarray:
        """Downscales oversized frames (e.g. 1080p mobile streams) to cap RAM and CPU usage."""
        h, w = frame.shape[:2]
        if w <= max_width:
            return frame
        scale = max_width / float(w)
        new_h = max(1, int(round(h * scale)))
        return cv2.resize(frame, (max_width, new_h), interpolation=cv2.INTER_AREA)

    def _get_candidate_sources(self) -> List[Any]:
        raw = str(self.camera_url).strip()
        if raw.isdigit():
            return [int(raw)]
        if raw.startswith("http://") or raw.startswith("https://"):
            clean = raw.rstrip("/")
            if clean.endswith("/video"):
                base = clean[:-6]
                return [clean, f"{base}/videofeed", f"{base}/mjpeg", base]
            elif clean.endswith("/videofeed"):
                base = clean[:-10]
                return [clean, f"{base}/video", base]
            elif any(clean.endswith(ext) for ext in ["/mjpeg", ".mjpg", ".mp4", "/shot.jpg"]):
                return [clean]
            else:
                return [f"{clean}/video", f"{clean}/videofeed", clean]
        return [raw]

    def _stream_http_mjpeg(self, url: str) -> bool:
        """
        Streams HTTP/HTTPS MJPEG (or single JPEG) using Python's TLS/socket stack
        instead of OpenCV's FFmpeg HTTP client, avoiding 2s timeout aborts and
        supporting ngrok-skip-browser-warning headers cleanly.
        Returns True if at least one valid frame was decoded before disconnect.
        """
        got_frame = False
        headers = {
            "ngrok-skip-browser-warning": "true",
            "User-Agent": "MetroSafety-Vision/1.0",
        }
        # Cloudflare Access service tokens stay on the backend and are never sent to the browser.
        if settings.cf_access_client_id and settings.cf_access_client_secret:
            headers["CF-Access-Client-Id"] = settings.cf_access_client_id
            headers["CF-Access-Client-Secret"] = settings.cf_access_client_secret
        # Extract embedded Basic Auth credentials (e.g. ngrok --basic-auth) for urllib.request
        parsed = urllib.parse.urlsplit(url)
        clean_url = url
        if parsed.username is not None:
            raw_user = urllib.parse.unquote(parsed.username)
            raw_pass = urllib.parse.unquote(parsed.password or "")
            token = base64.b64encode(f"{raw_user}:{raw_pass}".encode("utf-8")).decode("ascii")
            headers["Authorization"] = f"Basic {token}"
            host_port = parsed.hostname or ""
            if ":" in host_port:
                host_port = f"[{host_port}]"
            if parsed.port is not None:
                host_port = f"{host_port}:{parsed.port}"
            clean_url = urllib.parse.urlunsplit(
                (parsed.scheme, host_port, parsed.path, parsed.query, parsed.fragment)
            )
        req = urllib.request.Request(clean_url, headers=headers)
        ssl_ctx = ssl.create_default_context(cafile=certifi.where()) if clean_url.startswith("https://") else None

        try:
            with urllib.request.urlopen(req, timeout=10, context=ssl_ctx) as resp:
                content_type = (resp.headers.get("Content-Type") or "").lower()
                if "text/html" in content_type:
                    self.last_error = "Received HTML page instead of MJPEG video stream"
                    logger.warning("Camera #%s received HTML instead of video; check the tunnel path and Access policy.", self.camera_id)
                    return False

                # Parse multipart boundary if present so EXIF thumbnails never split a JPEG early
                raw_ct = resp.headers.get("Content-Type") or ""
                boundary = None
                if "boundary=" in raw_ct.lower():
                    b_part = raw_ct.split("boundary=", 1)[1].split(";", 1)[0].strip().strip('"')
                    if b_part:
                        boundary = (b_part if b_part.startswith("--") else f"--{b_part}").encode("ascii", errors="ignore")

                buf = bytearray()
                last_frame_ts = time.monotonic()

                while self.is_running:
                    chunk = resp.read(16384)
                    if not chunk:
                        break
                    buf.extend(chunk)

                    if boundary:
                        # Extract complete multipart JPEG frames cleanly using boundary markers
                        while True:
                            b_idx = buf.find(boundary)
                            if b_idx == -1:
                                if len(buf) > 2 * 1024 * 1024:
                                    buf.clear()
                                break
                            next_b = buf.find(boundary, b_idx + len(boundary))
                            if next_b == -1:
                                if b_idx > 0:
                                    del buf[:b_idx]
                                break

                            part = bytes(buf[b_idx + len(boundary) : next_b])
                            del buf[:next_b]

                            hdr_end = part.find(b"\r\n\r\n")
                            if hdr_end == -1:
                                continue
                            payload = part[hdr_end + 4 :]
                            soi = payload.find(b"\xff\xd8")
                            if soi == -1:
                                continue
                            frame = cv2.imdecode(np.frombuffer(payload[soi:], dtype=np.uint8), cv2.IMREAD_COLOR)
                            if frame is not None:
                                got_frame = True
                                self.last_error = None
                                last_frame_ts = time.monotonic()
                                frame = self._downscale_frame(frame)
                                with self._frame_lock:
                                    self.latest_frame = frame
                    else:
                        # Fallback SOI/EOI extraction for single-JPEG or boundary-less streams
                        while True:
                            start = buf.find(b"\xff\xd8")
                            if start == -1:
                                if len(buf) > 2:
                                    del buf[:-2]
                                break
                            if start > 0:
                                del buf[:start]
                            end = buf.find(b"\xff\xd9", 2)
                            if end == -1:
                                if len(buf) > 2 * 1024 * 1024:
                                    buf.clear()
                                break

                            jpg_bytes = bytes(buf[: end + 2])
                            del buf[: end + 2]

                            frame = cv2.imdecode(np.frombuffer(jpg_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)
                            if frame is not None:
                                got_frame = True
                                self.last_error = None
                                last_frame_ts = time.monotonic()
                                frame = self._downscale_frame(frame)
                                with self._frame_lock:
                                    self.latest_frame = frame

                    if (time.monotonic() - last_frame_ts) > 10.0:
                        self.last_error = "HTTP MJPEG stream stalled (>10s), reconnecting..."
                        logger.warning("Camera #%s HTTP MJPEG stalled for more than 10 seconds; reconnecting.", self.camera_id)
                        break

                    # If endpoint serves a single JPEG (e.g. /shot.jpg), re-poll cleanly
                    if "image/jpeg" in content_type and "multipart" not in content_type and got_frame:
                        break
        except urllib.error.HTTPError as e:
            self.last_error = f"Stream error (HTTP {e.code}). Check the source URL and tunnel access policy."
            logger.warning("Camera #%s HTTP MJPEG returned HTTP %s.", self.camera_id, e.code)
        except Exception as e:
            self.last_error = f"Stream error ({type(e).__name__}). Check the source URL and tunnel access policy."
            logger.warning("Camera #%s HTTP MJPEG read failed (%s).", self.camera_id, type(e).__name__)

        return got_frame

    def _grab_frames_loop(self):
        """Continuously grabs only the latest frame from the video source, preventing buffer lag."""
        os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "timeout;10000000|stimeout;10000000"
        candidates = self._get_candidate_sources()
        cap = None
        current_candidate_idx = 0
        consecutive_read_failures = 0

        while self.is_running:
            source = candidates[current_candidate_idx % len(candidates)]
            source_str = str(source)
            is_http_mjpeg = (
                (source_str.startswith("http://") or source_str.startswith("https://"))
                and not source_str.lower().endswith((".mp4", ".avi", ".mkv", ".mov"))
            )

            if is_http_mjpeg:
                if cap is not None:
                    try:
                        cap.release()
                    except Exception:
                        pass
                    cap = None
                logger.info("Camera #%s connecting via HTTP MJPEG.", self.camera_id)
                had_frames = self._stream_http_mjpeg(source_str)
                if not self.is_running:
                    break
                if not had_frames:
                    current_candidate_idx += 1
                    time.sleep(1.0)
                else:
                    time.sleep(0.05)
                continue

            if cap is None or not cap.isOpened():
                logger.info("Camera #%s opening its configured video source.", self.camera_id)
                try:
                    cap = cv2.VideoCapture(source, cv2.CAP_FFMPEG if source_str.startswith(("http", "rtsp")) else cv2.CAP_ANY)
                    try:
                        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                        cap.set(cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, 8000)
                        cap.set(cv2.CAP_PROP_READ_TIMEOUT_MSEC, 8000)
                    except Exception:
                        pass
                except Exception as e:
                    self.last_error = f"Capture open error ({type(e).__name__}). Check the camera source."
                    logger.warning("Camera #%s source open failed (%s).", self.camera_id, type(e).__name__)
                    cap = None
                    time.sleep(1.0)
                    current_candidate_idx += 1
                    continue

            ret, frame = cap.read()
            if not ret or frame is None:
                consecutive_read_failures += 1
                if consecutive_read_failures >= 20:
                    self.last_error = "Video read failed repeatedly, reconnecting..."
                    logger.warning(
                        "Camera #%s read failed repeatedly on %s, attempting reconnect...",
                        self.camera_id,
                        source
                    )
                    try:
                        cap.release()
                    except Exception:
                        pass
                    cap = None
                    consecutive_read_failures = 0
                    current_candidate_idx += 1
                    time.sleep(1.0)
                else:
                    time.sleep(0.1)
                continue

            consecutive_read_failures = 0
            self.last_error = None
            frame = self._downscale_frame(frame)
            with self._frame_lock:
                self.latest_frame = frame
            time.sleep(0.01)

        if cap is not None:
            try:
                cap.release()
            except Exception:
                pass

    def _inference_loop(self):
        """Runs ByteTrack person tracking and pose estimation on the newest available frame."""
        frame_count = 0
        fps_start_time = time.time()

        while self.is_running:
            frame = None
            with self._frame_lock:
                if self.latest_frame is not None:
                    frame = self.latest_frame.copy()

            if frame is None:
                time.sleep(0.03)
                continue

            t0 = time.time()
            annotated_frame = frame.copy()

            try:
                # 1. Shared 640x640 letterbox tensor for both ONNX Runtime models (zero PyTorch overhead)
                tensor, ratio, dw, dh = self._letterbox(frame, new_size=640)
                orig_shape = frame.shape[:2]

                pose_detections = self._infer_pose(
                    tensor, ratio, dw, dh, orig_shape, settings.ml_confidence_threshold
                )
                tracked_persons = self.tracker.update(pose_detections)

                # 2. Detect crowd heads using specialized Crowd ONNX model
                head_boxes: List[List[float]] = []
                try:
                    head_boxes = self._infer_crowd(
                        tensor, ratio, dw, dh, orig_shape, settings.ml_confidence_threshold
                    )
                except Exception:
                    pass
                head_count = len(head_boxes)

                self.head_count = head_count
                self.latest_head_boxes = head_boxes

                # Camera Motion Compensation (GMC) - Track camera rotation and ego-motion
                is_rotating, delta_theta, scene_rotation_deg = self.camera_motion_compensator.process_frame(
                    frame, [p["bbox"] for p in tracked_persons]
                )

                # Responsive person count: maximum of full-body persons or dense crowd heads
                self.person_count = max(len(tracked_persons), head_count)
                self.density_value, self.density_level = self.crowd_counter.calculate_density(
                    self.person_count, self.area_sq_meters
                )

                # 3. Evaluate Fall Detections for Tracked Persons
                active_falls = 0
                track_evaluations = []

                for person in tracked_persons:
                    t_id = person["track_id"]
                    t_box = person["bbox"]
                    matched_kpts = person.get("keypoints")
                    model_is_fall = bool(person.get("is_fall", False))

                    rule_status, conf = self.fall_detector.classify_person_fall(
                        track_id=t_id,
                        bbox=t_box,
                        keypoints=matched_kpts,
                        camera_rotating=is_rotating,
                        scene_rotation_deg=scene_rotation_deg
                    )

                    # Rotation Veto: If the camera is rotating, veto all fall alerts
                    if is_rotating:
                        status = "NOT_FALL"
                    else:
                        status = "FALL" if (model_is_fall or rule_status == "FALL") else "NOT_FALL"

                    if status == "FALL":
                        active_falls += 1

                    track_evaluations.append({
                        "track_id": t_id,
                        "status": status,
                        "confidence": conf,
                        "bbox": t_box,
                        "keypoints": matched_kpts
                    })

                self.fall_count = active_falls
                self.latest_evaluations = track_evaluations

                # 4. State Transition & DB Sync Logic
                now = time.time()
                count_changed = (self.person_count != getattr(self, '_prev_person_count', -1))
                should_periodic_sync = (now - self.last_sync_time) >= self.sync_interval or count_changed

                with get_db_connection() as conn:
                    cursor = conn.cursor()
                    telemetry_repo = TelemetryRepository(cursor)
                    alert_repo = AlertRepository(cursor)

                    for item in track_evaluations:
                        t_id = item["track_id"]
                        status = item["status"]
                        conf = item["confidence"]

                        transitioned_to_fall = telemetry_repo.upsert_fall_track(
                            camera_id=self.camera_id,
                            track_id=t_id,
                            status=status,
                            confidence=conf
                        )

                        # Trigger persistent alert ONLY on transition to FALL
                        if transitioned_to_fall:
                            self.alerts_sent_total += 1
                            alert_repo.create({
                                "alert_type": "FALL_DETECTED",
                                "severity": "CRITICAL",
                                "zone_id": self.zone_id,
                                "camera_id": self.camera_id,
                                "track_id": t_id,
                                "confidence": conf,
                                "message": f"Critical Fall Detected on Track ID #{t_id} [Camera #{self.camera_id}]",
                                "status": "new"
                            })
                            logger.warning("STATE TRANSITION: Track ID #%d FALL confirmed! Alert recorded.", t_id)

                    if should_periodic_sync:
                        self.last_sync_time = now
                        self._prev_person_count = self.person_count
                        # Upsert live crowd density immediately with head_count
                        telemetry_repo.upsert_crowd_density(
                            camera_id=self.camera_id,
                            camera_url="[encrypted]",
                            zone_id=self.zone_id,
                            person_count=self.person_count,
                            density_value=self.density_value,
                            density_level=self.density_level,
                            head_count=self.head_count
                        )
                        # Also sync zones table current_occupancy & density_level
                        try:
                            cursor.execute(
                                "UPDATE zones SET current_occupancy = ?, density_level = ? WHERE id = ?",
                                (self.person_count, self.density_level.lower(), self.zone_id)
                            )
                        except Exception as e:
                            logger.error("Failed to sync zone occupancy: %s", e)
                        # Prune ghost tracks
                        telemetry_repo.prune_stale_tracks(self.camera_id, seconds=10)
                        # Append permanent time-series history for Chart.js
                        telemetry_repo.insert_detection_history(
                            camera_id=self.camera_id,
                            zone_id=self.zone_id,
                            person_count=self.person_count,
                            density_value=self.density_value,
                            fall_count=self.fall_count,
                            alerts_sent=self.alerts_sent_total,
                            head_count=self.head_count
                        )

                # 5. Render Industrial Visual Overlays on Frame
                self._draw_overlays(annotated_frame, track_evaluations)

            except Exception as e:
                logger.error("Error during vision inference: %s", e, exc_info=True)

            # FPS calculation
            frame_count += 1
            elapsed = time.time() - fps_start_time
            if elapsed >= 1.0:
                self.fps = frame_count / elapsed
                frame_count = 0
                fps_start_time = time.time()

            # Encode as JPEG
            success, buffer = cv2.imencode(".jpg", annotated_frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
            if success:
                self.latest_annotated_frame = buffer.tobytes()

            # Throttle inference loop to avoid saturating low-CPU environments (e.g. Render 0.1 CPU)
            time_spent = time.time() - t0
            sleep_needed = max(0.05, 0.15 - time_spent)
            time.sleep(sleep_needed)

    def _draw_overlays(self, frame: Any, evaluations: List[Dict[str, Any]]):
        """Draws bounding boxes, ID tags, skeletons, and the top-left HUD bar."""
        h, w = frame.shape[:2]

        # Draw person bounding boxes & status
        for item in evaluations:
            t_id = item["track_id"]
            status = item["status"]
            x1, y1, x2, y2 = map(int, item["bbox"])

            # Technical Cobalt (BGR: 186, 82, 15) or Critical Red (BGR: 28, 28, 185)
            box_color = (28, 28, 185) if status == "FALL" else (186, 82, 15)
            cv2.rectangle(frame, (x1, y1), (x2, y2), box_color, 2)

            label = f"ID:{t_id} [{status}]"
            label_size, _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
            label_w, label_h = label_size

            # Label banner
            bg_y1 = max(0, y1 - label_h - 6)
            bg_y2 = y1
            cv2.rectangle(frame, (x1, bg_y1), (x1 + label_w + 8, bg_y2), box_color, -1)
            cv2.putText(
                frame,
                label,
                (x1 + 4, y1 - 4),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.45,
                (255, 255, 255),
                1,
                cv2.LINE_AA
            )

            # Draw pose keypoint dots if available
            kpts = item.get("keypoints")
            if kpts is not None:
                for kp in kpts:
                    kx, ky = int(kp[0]), int(kp[1])
                    kc = kp[2] if len(kp) > 2 else 1.0
                    if kc > 0.4 and 0 <= kx < w and 0 <= ky < h:
                        cv2.circle(frame, (kx, ky), 3, (0, 220, 255), -1)

        # Top-left HUD Bar
        hud_text = f"PEOPLE: {self.person_count} | HEADS: {self.head_count} | DENSITY: {self.density_value}/m2 [{self.density_level}] | FALLS: {self.fall_count} | FPS: {self.fps:.1f}"
        hud_bg_color = (15, 17, 20) # Carbon Slate
        cv2.rectangle(frame, (0, 0), (w, 32), hud_bg_color, -1)
        cv2.line(frame, (0, 32), (w, 32), (50, 55, 60), 1)

        status_dot_color = (28, 28, 185) if self.fall_count > 0 else ((15, 140, 45) if self.density_level == "LOW" else (9, 83, 180))
        cv2.circle(frame, (16, 16), 5, status_dot_color, -1)

        cv2.putText(
            frame,
            hud_text,
            (30, 21),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.48,
            (237, 237, 236),
            1,
            cv2.LINE_AA
        )

        # Camera Rotation Indicator on HUD
        if getattr(self.camera_motion_compensator, "is_camera_rotating", False):
            cv2.rectangle(frame, (w - 220, 4), (w - 10, 28), (9, 83, 180), -1)
            cv2.putText(
                frame,
                "[ROTATION VETO: ACTIVE]",
                (w - 215, 20),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.40,
                (255, 255, 255),
                1,
                cv2.LINE_AA
            )

    def _create_standby_frame(self) -> Optional[bytes]:
        try:
            import numpy as np
            img = np.full((480, 854, 3), (17, 15, 13), dtype=np.uint8) # Carbon Slate
            # CAD-style frame border
            cv2.rectangle(img, (20, 20), (834, 460), (46, 42, 38), 1)
            cv2.putText(img, f"METRO DEFENSE INTELLIGENCE - CAMERA #{self.camera_id}", (40, 55), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (237, 237, 236), 1, cv2.LINE_AA)
            cv2.putText(img, "TARGET SOURCE: [PROTECTED CAMERA SOURCE]", (40, 88), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (166, 161, 155), 1, cv2.LINE_AA)
            cv2.putText(img, "[CONNECTING TO VIDEO STREAM...]", (40, 130), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (31, 78, 217), 2, cv2.LINE_AA)
            
            # Diagnostic guidance
            cv2.putText(img, "DIAGNOSTIC STATUS & HOW TO CONNECT:", (40, 175), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (220, 220, 220), 1, cv2.LINE_AA)
            cv2.putText(img, "* Cloud Deployment (Render): Private LAN IPs cannot be reached directly.", (40, 205), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (100, 180, 240), 1, cv2.LINE_AA)
            cv2.putText(img, "  Run: cloudflared tunnel --url http://<PHONE_IP>:8080", (40, 228), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (180, 180, 180), 1, cv2.LINE_AA)
            cv2.putText(img, "  Paste the https://...trycloudflare.com/video URL and click Connect.", (40, 250), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (180, 180, 180), 1, cv2.LINE_AA)
            cv2.putText(img, "* Local Dev: Ensure phone and PC share the same Wi-Fi/hotspot.", (40, 290), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (240, 180, 100), 1, cv2.LINE_AA)
            cv2.putText(img, "* Or click 'Webcam (0)' in the console toolbar to use local camera.", (40, 325), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (140, 140, 140), 1, cv2.LINE_AA)
            if self.last_error:
                cv2.putText(img, f"LAST ERROR: {self.last_error[:88]}", (40, 365), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (60, 80, 230), 1, cv2.LINE_AA)
            
            ret, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 80])
            return buf.tobytes() if ret else None
        except Exception:
            return None

    async def generate_mjpeg_frames(self):
        """Yields MJPEG stream chunks for multipart StreamingResponse non-blockingly."""
        while self.is_running:
            if self.latest_annotated_frame is not None:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + self.latest_annotated_frame + b"\r\n"
                )
            else:
                standby_bytes = self._create_standby_frame()
                if standby_bytes:
                    yield (
                        b"--frame\r\n"
                        b"Content-Type: image/jpeg\r\n\r\n" + standby_bytes + b"\r\n"
                    )
            await asyncio.sleep(0.04) # ~25 FPS non-blocking


