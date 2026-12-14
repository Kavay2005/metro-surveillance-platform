import os
import logging
from pathlib import Path
from typing import Dict
from dotenv import load_dotenv
from huggingface_hub import hf_hub_download
import onnxruntime as ort

load_dotenv()

logger = logging.getLogger("metro_platform.model_loader")

BASE_DIR = Path(__file__).resolve().parent


def _resolve_onnx_or_download(
    local_rel_path: str,
    hf_filename: str,
) -> Path:
    """
    1. Checks local weights directory first.
    2. If missing and HF_REPO_ID is set, downloads from Hugging Face Hub into HF cache.
    3. Otherwise raises a clear RuntimeError explaining HF_REPO_ID is required.
    """
    local_path = BASE_DIR / local_rel_path
    if local_path.is_file() and local_path.stat().st_size > 0:
        logger.info("Using local model weights: %s", local_path)
        return local_path

    repo_id = os.environ.get("HF_REPO_ID", "").strip()
    if repo_id:
        token = os.environ.get("HF_TOKEN") or None
        revision = os.environ.get("HF_MODEL_REVISION", "main").strip() or "main"
        downloaded_path = hf_hub_download(
            repo_id=repo_id,
            filename=hf_filename,
            revision=revision,
            token=token,
        )
        logger.info("Downloaded %s from Hugging Face Hub (%s@%s)", hf_filename, repo_id, revision)
        return Path(downloaded_path)

    raise RuntimeError(
        f"ONNX model '{hf_filename}' not found locally at '{local_path}' and HF_REPO_ID is not set. "
        "Set HF_REPO_ID=<username>/<repo> (and HF_TOKEN if private) in your Render Environment Variables."
    )


def download_models() -> Dict[str, Path]:
    """Resolves or downloads both ONNX models and returns their local Paths."""
    crowd_model_path = _resolve_onnx_or_download(
        local_rel_path="ml/crowd_detection/weights/Crowd.onnx",
        hf_filename="crowd_detection/Crowd.onnx",
    )
    pose_model_path = _resolve_onnx_or_download(
        local_rel_path="ml/fall_pose/weights/pose.onnx",
        hf_filename="fall_pose/pose.onnx",
    )
    return {
        "crowd_detection": crowd_model_path,
        "fall_pose": pose_model_path,
    }


def load_models() -> Dict[str, ort.InferenceSession]:
    """Downloads (if needed) and loads both ONNX models into low-memory ONNX Runtime sessions."""
    paths = download_models()
    sess_opts = ort.SessionOptions()
    sess_opts.enable_cpu_mem_arena = False
    sess_opts.enable_mem_pattern = False
    sess_opts.intra_op_num_threads = 1
    sess_opts.inter_op_num_threads = 1

    crowd_model = ort.InferenceSession(
        str(paths["crowd_detection"]),
        sess_options=sess_opts,
        providers=["CPUExecutionProvider"],
    )
    pose_model = ort.InferenceSession(
        str(paths["fall_pose"]),
        sess_options=sess_opts,
        providers=["CPUExecutionProvider"],
    )
    return {
        "crowd_detection": crowd_model,
        "fall_pose": pose_model,
    }
