e# Metro Surveillance Platform: live-stream + first-admin deployment fix

This bundle prepares a source-code update for the current `master` layout. It is **not deployed to Render or Cloudflare by this bundle**. The patch anchor test uses a synthetic fixture; the real repository build and deployed live stream have not been run from this environment. The GitHub connection available during this run allowed repository reads but rejected branch creation with HTTP 403, so apply this bundle to a local clone and push it using an account with repository write access.

## What the update changes

1. **Real stream readiness:** `POST /api/v1/streams/{camera_id}/start` waits for a decodable frame before reporting success. A wrong tunnel URL, unreachable phone, or HTML Access challenge now produces a clear error instead of a false “connected” state.
2. **Authenticated video element:** a signed, camera-specific feed ticket is requested by the authenticated API and passed to the MJPEG `<img>` request. The ticket expires after 90 seconds. Start/stop and camera/data routes require a valid login.
3. **Camera source protection:** camera URLs (including any `username:password@` part) are AES-256-GCM encrypted before writing to the camera table. Camera list APIs no longer return the source URL. The encryption key stays in Render. Legacy plaintext camera URLs are encrypted the next time that camera is started.
4. **Private-IP guard:** a Render deployment rejects literal private/loopback camera IP addresses with a message directing you to a public tunnel URL. Local development can set `ALLOW_PRIVATE_CAMERA_SOURCES=true`.
5. **Database safety:** when `DB_ALLOW_SQLITE_FALLBACK=false`, a TiDB/MySQL outage fails closed instead of silently writing users and data into Render's local SQLite file. Startup no longer seeds `admin/admin123`, deletes extra cameras/zones, or clears historical stream data.
6. **First administrator setup through Brevo:** the administrator requests a temporary password using the one-time bootstrap key. The backend generates the password, emails it using Brevo, and stores only its bcrypt hash in TiDB. The temporary password expires and the first successful login must immediately set a permanent password. Public registration is disabled.

## 1. Apply the code changes

Extract `metro-surveillance-stream-auth-fix.zip` into your local repository folder. From the repository root (the folder containing `backend/` and `frontend/`), run:

```bash
python metro-fix-bundle/apply_metro_fix.py
```

The script validates expected source anchors before writing and creates a `.metro-fix-backup-YYYYMMDD-HHMMSS/` directory with copies of every modified existing file. If it reports `PATCH ABORTED`, it has not written any staged changes; do not force it against a different repository version.

Then build locally:

```bash
# Backend
python -m pip install -r backend/requirements.txt
python -m compileall -q backend

# Frontend
cd frontend
npm install
npm run build
```

Check the changes, commit, and push:

```bash
git status
git diff --check
git diff
# review first, then commit and push to the branch that triggers your Render deployment
```

## 2. Configure Render environment variables

Set these in **Render → your backend service → Environment**. Use the exact TiDB connection values shown by TiDB Cloud's connection dialog; do not guess the host, user, database, port, or CA certificate.

```env
DB_DRIVER=mysql
DB_HOST=<TiDB-host-from-connect-dialog>
DB_PORT=<TiDB-port-from-connect-dialog>
DB_USER=<TiDB-application-user>
DB_PASSWORD=<rotated-TiDB-password>
DB_NAME=<TiDB-database-name>
DB_TLS_ENABLED=true
DB_ALLOW_SQLITE_FALLBACK=false

SECRET_KEY=<new-random-secret-at-least-32-characters>
CAMERA_CONFIG_ENCRYPTION_KEY=<base64-url-safe-32-byte-key>
ALLOW_PRIVATE_CAMERA_SOURCES=false
STREAM_START_TIMEOUT_SECONDS=25

FRONTEND_URL=https://<your-cloudflare-pages-domain>
CORS_ORIGINS=https://<your-cloudflare-pages-domain>
CORS_ORIGIN_REGEX=https://.*\.pages\.dev

HF_REPO_ID=<your-Hugging-Face-model-repository>
HF_TOKEN=<read-only-Hugging-Face-token-if-private>
HF_MODEL_REVISION=main

BREVO_API_KEY=<Brevo-transactional-API-key>
BREVO_SENDER_EMAIL=<verified-sender-address>
BREVO_SENDER_NAME=Metro Platform
INITIAL_ADMIN_EMAIL=<the-one-admin-email-you-control>
INITIAL_ADMIN_BOOTSTRAP_KEY=<new-random-one-time-setup-key>
INITIAL_ADMIN_TEMP_PASSWORD_HOURS=24

# Only when the camera hostname is protected by a Cloudflare Access Service Auth policy:
CF_ACCESS_CLIENT_ID=<Cloudflare-service-token-client-id>
CF_ACCESS_CLIENT_SECRET=<Cloudflare-service-token-client-secret>
```

Generate secrets locally, not in frontend source code or Git:

```bash
# JWT signing secret
python -c "import secrets; print(secrets.token_urlsafe(64))"

# Camera-source AES-256-GCM key (keep the value permanently; changing it makes saved encrypted sources unreadable)
python -c "import secrets,base64; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"

# One-time admin bootstrap key
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

**Important:** use a TiDB application account that can create/alter the application tables during this deployment. The startup migration adds the first-login columns and expands camera source columns. Keep `DB_ALLOW_SQLITE_FALLBACK=false` in production. Do not put any of these values in Cloudflare Pages `VITE_` variables.

If you have deployed the previous code with the committed database password or JWT signing secret, rotate both at the provider before deploying this update. Removing a secret from the latest Git commit does not revoke it from earlier history.

## 3. Configure Brevo

1. In Brevo, create or select a transactional sender and verify the sending email/domain.
2. Generate a transactional API key.
3. Put the API key only in Render as `BREVO_API_KEY`.
4. Put the verified sender address in `BREVO_SENDER_EMAIL`.
5. Do not place the Brevo key in React, Cloudflare Pages, TiDB, or Git.

The implementation calls `POST https://api.brevo.com/v3/smtp/email` with the `api-key` header. Brevo requires a configured sender. See [Brevo's transactional email API](https://developers.brevo.com/reference/send-transac-email) and [transactional email setup](https://developers.brevo.com/docs/send-a-transactional-email).

## 4. First administrator login

After the backend and frontend deploy successfully:

1. Open the Metro login page and choose **First-time Admin**.
2. Enter exactly the email configured as `INITIAL_ADMIN_EMAIL` and the `INITIAL_ADMIN_BOOTSTRAP_KEY` value from Render.
3. The backend creates a cryptographically random temporary password. TiDB stores only the bcrypt hash and the expiry timestamp. Brevo emails the temporary password to the allow-listed address.
4. Return to **Sign In** and enter the email and temporary password from the email.
5. Metro will block the rest of the API until a permanent password (at least 12 characters) is set.
6. After the permanent password is saved and you can enter the dashboard, remove `INITIAL_ADMIN_BOOTSTRAP_KEY` from Render and redeploy. The endpoint will then be disabled because the bootstrap key is absent.

The previous `admin / admin123` seed account is deactivated by the migration. Do not try to use it.

## 5. Configure the phone camera stream

A Render backend cannot directly route to a phone's private Wi-Fi IP such as `192.168.1.100`. Being on the same Wi-Fi from your browser does not put Render on that LAN.

1. Keep a laptop, mini-PC, or Raspberry Pi online on the **same Wi-Fi** as the phone.
2. Make sure the phone camera application exposes an HTTP/MJPEG endpoint, for example `http://192.168.1.100:8080/video`.
3. Create a **named Cloudflare Tunnel** on the laptop/mini-PC and route a hostname such as `cam01.example.com` to that local phone URL. Use a stable hostname for production; a temporary Quick Tunnel URL changes and should be treated as a test endpoint.
4. If you enable Cloudflare Access, create a **Service Auth** policy for the camera hostname and create a service token. Put the client ID and secret in Render as `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`. The backend attaches these headers to the camera request; the browser never receives them.
5. In Metro → Zones / Live Stream, paste the public HTTPS tunnel stream URL, e.g. `https://cam01.example.com/video`, and click **Connect**. The backend tests the stream before it says that it is connected.
6. To use a previously saved camera source, leave the input empty and click **Connect**. The source is read from TiDB and decrypted only inside the backend.

The database stores the encrypted source URL (including any embedded camera username/password). The camera list API returns no source URL, and the frontend no longer writes the URL into `localStorage`.

## 6. Cloudflare Pages environment

Configure only public routing values in Cloudflare Pages:

```env
VITE_API_URL=https://<your-render-backend-host>
VITE_WS_URL=wss://<your-render-backend-host>/ws/live
```

Use the variable names already supported by `frontend/src/utils/constants.ts` in your deployment. Never add `SECRET_KEY`, TiDB credentials, Brevo keys, camera encryption keys, camera passwords, or Cloudflare Access service-token secrets to a `VITE_` variable.

## 7. Verify the deployment

Open these URLs in a browser after Render redeploys:

- `https://<render-host>/health` — should return `healthy` and `database: connected`. With SQLite fallback disabled, a TiDB failure returns HTTP 503 instead of silently writing local data.
- `https://<render-host>/model-status` — `crowd_detection_loaded` and `fall_pose_loaded` should both be true. If not, inspect Render startup logs and verify the Hugging Face repository/model paths and token.
- Sign in through Metro, request the initial admin email, sign in with the temporary password, then set the permanent password.
- Add the public tunnel URL in Live Stream. The start request should return only after a video frame is received. A private `192.168.x.x` address should show the tunnel instruction rather than falsely reporting connected.

If the deployed site still fails after these checks, capture the response body from `POST /api/v1/streams/1/start`, Render logs around the same time, `/health`, `/model-status`, and the phone/tunnel URL **without sharing camera passwords or service tokens**. Those identify whether the failure is TiDB, model loading, Cloudflare Access, tunnel routing, or the phone's MJPEG endpoint.
