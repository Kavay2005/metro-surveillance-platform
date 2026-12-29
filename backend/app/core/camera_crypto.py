import base64
import os
from urllib.parse import urlsplit, urlunsplit

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings

_PREFIX = "enc:v1:"
_AAD = b"metro-platform-camera-source:v1"


def _encryption_key() -> bytes:
    encoded = (settings.camera_config_encryption_key or "").strip()
    if not encoded:
        raise RuntimeError(
            "CAMERA_CONFIG_ENCRYPTION_KEY is missing. Configure a base64-encoded 32-byte key in Render."
        )
    try:
        key = base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4))
    except Exception as exc:
        raise RuntimeError("CAMERA_CONFIG_ENCRYPTION_KEY is not valid URL-safe base64.") from exc
    if len(key) != 32:
        raise RuntimeError("CAMERA_CONFIG_ENCRYPTION_KEY must decode to exactly 32 bytes.")
    return key


def encrypt_camera_source(source: str) -> str:
    value = str(source or "").strip()
    if not value:
        return ""
    if value.startswith(_PREFIX):
        return value
    nonce = os.urandom(12)
    encrypted = AESGCM(_encryption_key()).encrypt(nonce, value.encode("utf-8"), _AAD)
    payload = base64.urlsafe_b64encode(nonce + encrypted).decode("ascii").rstrip("=")
    return _PREFIX + payload


def decrypt_camera_source(stored_value: str) -> str:
    value = str(stored_value or "").strip()
    if not value:
        return ""
    # Existing rows are plaintext from the old schema. StreamService re-encrypts
    # them on the next successful configuration update/start.
    if not value.startswith(_PREFIX):
        return value
    payload = value[len(_PREFIX):]
    try:
        raw = base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
        nonce, ciphertext = raw[:12], raw[12:]
        if len(nonce) != 12 or not ciphertext:
            raise ValueError("Malformed encrypted camera source")
        return AESGCM(_encryption_key()).decrypt(nonce, ciphertext, _AAD).decode("utf-8")
    except Exception as exc:
        raise RuntimeError("Stored camera source cannot be decrypted. Check the Render encryption key.") from exc


def mask_camera_source(stored_value: str) -> str:
    """Returns a display-safe camera source with any embedded username/password masked."""
    try:
        plain = decrypt_camera_source(stored_value)
    except Exception:
        return "[encrypted source]"
    if not plain:
        return ""
    if plain.isdigit():
        return f"Local Webcam ({plain})"
    parsed = urlsplit(plain)
    if not parsed.scheme or not parsed.hostname:
        return plain
    host_port = parsed.hostname
    if ":" in host_port and not host_port.startswith("["):
        host_port = f"[{host_port}]"
    if parsed.port is not None:
        host_port = f"{host_port}:{parsed.port}"
    netloc = f"***:***@{host_port}" if parsed.username is not None else host_port
    return urlunsplit((parsed.scheme, netloc, parsed.path, parsed.query, ""))
