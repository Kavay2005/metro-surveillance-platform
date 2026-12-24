import json
import logging
import urllib.error
import urllib.request

from app.core.config import settings

logger = logging.getLogger("metro_platform.email_service")
RESEND_SEND_URL = "https://api.resend.com/emails"


def send_temporary_admin_password(recipient_email: str, temporary_password: str, expires_hours: int) -> None:
    """Sends the one-time administrator password via Resend."""
    resend_key = (settings.resend_api_key or "").strip()
    if not resend_key:
        raise RuntimeError("Resend is not configured. Set RESEND_API_KEY in Render.")

    from_email = (settings.resend_from_email or "").strip() or "Metro Platform <onboarding@resend.dev>"

    # The temporary password is sent once by email. Only its bcrypt hash is stored in TiDB.
    safe_password = temporary_password.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    payload = {
        "from": from_email,
        "to": [recipient_email],
        "subject": "Your Metro Platform administrator sign-in",
        "text": (
            "Your Metro Platform administrator account is ready.\n\n"
            f"Email: {recipient_email}\n"
            f"Temporary password: {temporary_password}\n\n"
            f"This temporary password expires in {expires_hours} hours. Sign in at your Metro dashboard "
            "and immediately choose a new permanent password. Do not forward this email."
        ),
        "html": (
            "<html><body style='font-family:Arial,sans-serif;color:#172033'>"
            "<h2>Metro Platform administrator access</h2>"
            "<p>Your first administrator sign-in has been created.</p>"
            f"<p><b>Email:</b> {recipient_email}</p>"
            f"<p><b>Temporary password:</b> <code>{safe_password}</code></p>"
            f"<p>This password expires in {expires_hours} hours. Sign in to the Metro dashboard "
            "and replace it immediately with a permanent password.</p>"
            "<p>Do not forward or share this message.</p></body></html>"
        ),
    }
    request = urllib.request.Request(
        RESEND_SEND_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
            "Authorization": f"Bearer {resend_key}",
            "User-Agent": "metro-platform/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            if response.status not in (200, 201, 202):
                raise RuntimeError(f"Resend returned HTTP {response.status}.")
    except urllib.error.HTTPError as exc:
        logger.error("Resend rejected the administrator email (HTTP %s).", exc.code)
        raise RuntimeError(f"Resend could not send the administrator email (HTTP {exc.code}).") from exc
    except urllib.error.URLError as exc:
        logger.error("Resend email request failed: %s", exc.reason)
        raise RuntimeError("Could not connect to Resend to send the administrator email.") from exc
    logger.info("Sent the initial administrator sign-in email via Resend to %s.", recipient_email)
