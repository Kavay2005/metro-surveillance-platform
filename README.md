# Metro Platform Safety Intelligence System

An enterprise real-time computer vision and station telemetry platform designed to monitor metro station platforms for crowd congestion, head counts, and passenger fall incidents. The system combines a FastAPI raw-SQL backend, a multi-model neural vision pipeline with camera rotation invariance, and a React + TypeScript operational dashboard.

---

## Table of Contents

- [Project Description](#project-description)
- [Key Capabilities](#key-capabilities)
- [Architecture & Tech Stack](#architecture--tech-stack)
- [Directory Structure](#directory-structure)
- [Prerequisites](#prerequisites)
- [Getting Started (How to Run)](#getting-started-how-to-run)
  - [1. Start the Backend](#1-start-the-backend)
  - [2. Start the Frontend](#2-start-the-frontend)
- [Configuration](#configuration)
  - [Database (MySQL & SQLite Fallback)](#database-mysql--sqlite-fallback)
  - [Camera Stream Sources](#camera-stream-sources)
- [Default Sign-In Credentials](#default-sign-in-credentials)
- [Dashboard Pages](#dashboard-pages)
- [API & WebSocket Reference](#api--websocket-reference)
- [Telemetry Database Lifecycle](#telemetry-database-lifecycle)

---

## Project Description

Metro stations experience high passenger throughput and dynamic safety risks near platform edges. This platform provides automated, continuous situational awareness by ingesting live video feeds (local webcams, IP camera HTTP/MJPEG streams, or RTSP streams) and running parallel computer vision tasks:

1. **Person Detection & Multi-Object Tracking**: Assigns persistent Track IDs to passengers across frames.
2. **Crowd & Head Counting**: Evaluates both full-body detections and dedicated head detections (`Crowd.pt`) to calculate real-time passenger counts and area density (persons per square meter) across configured station zones.
3. **Pose Estimation & Rotation-Invariant Fall Detection**: Analyzes bounding box geometry and 17-keypoint skeletal pose (`pose.pt`) combined with **Global Motion Compensation (GMC)** (`CameraMotionCompensator`) so camera pan, tilt, roll, or physical shaking does not trigger false fall alerts.
4. **State-Transition Alerting & Live Console**: Emits critical fall alerts strictly on state transitions (`NOT_FALL` to `FALL`), streams annotated MJPEG video with live telemetry overlays, and logs historical metrics for trend analysis.

---

## Key Capabilities

- **Live Annotated Video Stream**: Multipart MJPEG stream (`/api/v1/streams/{camera_id}/feed`) displaying bounding boxes, Track IDs, skeletal keypoints, rotation veto status, and a real-time HUD (`PEOPLE`, `HEADS`, `DENSITY`, `FALLS`, `FPS`).
- **Camera Rotation Invariance (GMC)**:
  - Masks out foreground human bounding boxes and tracks static background features using Shi-Tomasi corners and Lucas-Kanade optical flow (`cv2.estimateAffinePartial2D` with RANSAC).
  - Vetoes fall triggers during active camera rotation plus a stabilization cooldown window.
  - Evaluates human spine vectors and bounding box aspect ratios relative to the estimated scene gravity vector rather than raw image axes.
- **Layered Raw-SQL Backend**: Structured `Controller -> Service -> Repository -> Database` architecture without an ORM, using parameterized SQL queries supporting both MySQL and SQLite.
- **Real-Time Dashboard & Analytics**: Live telemetry polling, WebSocket notifications (`/ws/live`), interactive zone thresholds, alert acknowledgment / false-alarm workflows, and historical Chart.js visualizations.

---

## Architecture & Tech Stack

### Backend (`backend/`)
- **Framework**: FastAPI (`uvicorn` ASGI server)
- **Computer Vision & ML**: Ultralytics (`Crowd.pt`, `pose.pt`, `yolov8n.pt`), OpenCV (`cv2`), NumPy
- **Configuration**: `pydantic-settings` reading `backend/resources/application.properties`
- **Database**: Parameterized Raw SQL via `PyMySQL` (MySQL) with automatic `sqlite3` fallback (`backend/local_fallback.db`)
- **Authentication**: JWT (`python-jose`, HS256) and `passlib[bcrypt]` password hashing

### Frontend (`frontend/`)
- **Framework**: React 19, TypeScript, Vite
- **State Management**: Redux Toolkit + RTK Query (`auth`, `zone`, `metrics`, `alert`, `camera`, `ui`, `settings` slices)
- **Routing**: React Router (`react-router-dom`)
- **UI & Visualization**: Tailwind CSS v4, PrimeReact, Chart.js (`react-chartjs-2`), GSAP, Lenis

---

## Directory Structure

```text
metro_platform/
├── AGENTS.md                        # Workspace engineering & UI standards
├── README.md                        # Project overview and startup guide
├── backend/
│   ├── main.py                      # FastAPI entry point, lifespan, routers, health endpoint
│   ├── run_backend.py               # Convenience Uvicorn runner script (port 8000)
│   ├── requirements.txt             # Python dependencies
│   ├── local_fallback.db            # Local SQLite fallback database (auto-created when MySQL unavailable)
│   ├── ml/
│   │   ├── crowd_detection/         # Crowd head model weights (Crowd.pt) & data.yaml
│   │   ├── fall_pose/               # Fall pose model weights (pose.pt) & data.yaml
│   │   └── trackers/                # Tracker configuration (bytetrack.yaml)
│   ├── resources/
│   │   ├── application.properties   # Central runtime configuration (DB, JWT, ML, camera)
│   │   ├── schema.sql               # SQLite DDL schema
│   │   └── schema_mysql.sql         # MySQL DDL schema
│   └── app/
│       ├── common/                  # Enums & global exception handlers
│       ├── controllers/             # REST & WebSocket API routers
│       ├── core/                    # Config, raw-SQL DB pool, JWT security
│       ├── dto/                     # Pydantic request/response schemas
│       ├── repositories/            # Parameterized Raw SQL data-access layer
│       ├── services/                # Business logic & stream management
│       └── vision/                  # VisionPipeline, FallDetector, CrowdCounter, GMC
└── frontend/
    ├── package.json                 # Node dependencies & npm scripts
    ├── vite.config.ts               # Vite dev server (port 3000) & /api + /ws proxy
    └── src/
        ├── api/                     # RTK Query API slices & WebSocket client
        ├── components/              # Reusable UI components & FallAlertModal
        ├── hooks/                   # Typed Redux hooks
        ├── layout/                  # MainLayout, Navbar, Footer
        ├── pages/                   # Dashboard, Zones, Alerts, Analytics, Settings, Login
        ├── routes/                  # Protected routes configuration
        ├── slices/                  # Redux Toolkit state slices
        ├── types/                   # TypeScript interfaces
        └── utils/                   # Formatting & crowd level utilities
```

---

## Prerequisites

- **Python**: 3.10+ (tested on Python 3.12) with packages from `backend/requirements.txt` plus `ultralytics`, `opencv-python`, and `pymysql` (if using MySQL).
- **Node.js & npm**: Node.js 18+ recommended for the Vite + React frontend.
- **Database** *(optional)*: MySQL 8.0+ running on `127.0.0.1:3306` (if unavailable, the backend automatically falls back to SQLite).

---

## Getting Started (How to Run)

Open two terminals: one for the backend API/vision server and one for the frontend web application.

### 1. Start the Backend

The backend uses relative paths for ML weights, tracker configs, and `resources/application.properties`. Always run it from inside the `backend/` directory:

```powershell
cd backend
```

Install dependencies if needed:

```powershell
pip install -r requirements.txt
```

Start the FastAPI server using one of the following commands:

```powershell
# Option A: Runner script (recommended)
python run_backend.py

# Option B: Uvicorn directly with hot-reload
uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# Option C: Execute main.py directly
python main.py
```

Once running, the backend is available at:
- **API Base**: `http://localhost:8000`
- **Swagger UI (Interactive Docs)**: `http://localhost:8000/docs`
- **ReDoc**: `http://localhost:8000/redoc`
- **Health Check**: `http://localhost:8000/health`
- **WebSocket Stream**: `ws://localhost:8000/ws/live`

### 2. Start the Frontend

In a second terminal, navigate to `frontend/`, install packages, and start the Vite development server:

```powershell
cd frontend
npm install
npm run dev
```

Vite serves the dashboard at **`http://localhost:3000`** and automatically proxies `/api` and `/ws` requests to `http://localhost:8000` (configured in `frontend/vite.config.ts`).

To create a production build and run type checks:

```powershell
cd frontend
npm run build
```

---

## Configuration

Runtime backend settings are centralized in `backend/resources/application.properties`.

### Database (MySQL Connection Pooling & SQLite Fallback)
- Default driver is `db.driver=mysql` (`127.0.0.1:3306`, database `metro_safety`).
- **Connection Pooling (`MySQLConnectionPool`)**: Keeps a thread-safe pool of open `PyMySQL` connections in memory (`db.pool.max_size=10`, `db.pool.timeout_seconds=10`) to avoid opening a new connection on every request and hitting free-tier connection limits.
- **Serverless Cloud Resilience (Render + TiDB Cloud)**:
  - `db.pool.pre_ping=true` & `db.pool.ping_idle_seconds=30`: Validates idle pooled connections (`ping(reconnect=False)`) if unused for `>= 30` seconds, preventing `MySQL server has gone away` errors without extra round-trips on active traffic.
  - `db.pool.recycle_seconds=280`: Refreshes connections older than 280 seconds before serverless MySQL drops idle links.
  - `db.tls_enabled=true` & `db.tls_ca=<path>`: Optional TLS configuration for cloud MySQL providers such as TiDB Cloud.
- On startup, `init_db()` applies the DDL schema (`schema_mysql.sql` or `schema.sql`) and runs backward-compatible `ALTER TABLE` checks.
- If MySQL cannot be reached, `get_db_connection()` automatically falls back to local SQLite (`backend/local_fallback.db`).

### Cloud Deployment (Render + Cloudflare Pages)
- **CORS Policy (`CORSMiddleware`)**:
  - Set `FRONTEND_URL` (e.g., `https://your-app.pages.dev`) or `CORS_ORIGINS` (comma-separated) in Render environment variables.
  - `CORS_ORIGIN_REGEX` defaults to `https://.*\.pages\.dev` so Cloudflare Pages preview branch deployments (`<hash>.<project>.pages.dev`) are permitted alongside production.
- **Render Health Check (`/health`)**:
  - `GET /health` executes a lightweight `SELECT 1` database probe and returns `200 OK` (`{"status": "healthy", "database": "connected"}`) or `503 Service Unavailable` if the database is unreachable.

### How to Run in Live Production (TiDB Cloud + Hugging Face + Render + Cloudflare Pages + Tunnel)

In production, four independent cloud services work together alongside your local phone/laptop camera tunnel:

```text
Phone IP Webcam (http://192.168.1.100:8080/video)
   │
   ▼  (exposed via cloudflared / ngrok running on your laptop)
Public Tunnel URL (https://bright-river-stone-owl.trycloudflare.com/video)
   │
   ▼  (Render Backend reads frames via cv2.VideoCapture)
Render FastAPI Backend (https://your-backend.onrender.com)
   ├── Downloads .onnx models once at startup ◀── Hugging Face Hub (HF_REPO_ID)
   ├── Stores counts, tracks & alerts        ──▶ TiDB Cloud MySQL (TLS + Connection Pool)
   │
   ▼  (streams annotated MJPEG + WebSocket alerts)
Cloudflare Pages Dashboard (https://your-app.pages.dev)
```

#### Step 1: Upload ONNX Models to Hugging Face Hub
Upload your exported ONNX models (`Crowd.onnx` and `pose.onnx`) to a Hugging Face model repository (e.g., `yourusername/vision-models`) using this exact folder structure:
```text
crowd_detection/Crowd.onnx
fall_pose/pose.onnx
```

#### Step 2: Set Up Serverless MySQL (TiDB Cloud)
Create a TiDB Cloud cluster and database (`metro_safety`), and note your host, port (`4000`), username, password, and CA certificate path (if using TLS).

#### Step 3: Deploy the Backend on Render
Create a Render Web Service pointing to `backend/` (Root Directory: `backend`, Start Command: `python run_backend.py`) and set these environment variables (see `.env.example`):
- **Database & Pool**:
  - `DB_DRIVER=mysql`, `DB_HOST=<tidb-host>`, `DB_PORT=4000`, `DB_USER=<user>`, `DB_PASSWORD=<pass>`, `DB_NAME=metro_safety`
  - `DB_TLS_ENABLED=true`, `DB_TLS_CA=/etc/ssl/certs/ca-certificates.crt`
  - `DB_POOL_MAX=10`, `DB_POOL_PRE_PING=true`, `DB_POOL_PING_IDLE_SECONDS=30`, `DB_POOL_RECYCLE_SECONDS=280`
- **Security & CORS**:
  - `SECRET_KEY=<long-random-string>`
  - `FRONTEND_URL=https://your-app.pages.dev`
  - `CORS_ORIGINS=https://your-app.pages.dev,http://localhost:3000`
  - `CORS_ORIGIN_REGEX=https://.*\.(pages\.dev|hf\.space)`
- **Hugging Face Models & Camera Startup**:
  - `HF_REPO_ID=yourusername/vision-models`
  - `HF_TOKEN=<your_hf_read_token>` (only required if the HF repo is private)
  - `HF_MODEL_REVISION=main`
  - `CAMERA_AUTO_START=false` (Render boots cleanly and waits for you to connect a tunnel URL)
- **Render Health Check Path**: `/health` (returns `200 OK` when `SELECT 1` succeeds; `/model-status` verifies both ONNX models loaded once at startup).

#### Step 4: Deploy the Frontend on Cloudflare Pages
Create a Cloudflare Pages project with Root Directory `frontend`, Build Command `npm run build`, Build Output `dist`, and set these build-time environment variables (see `frontend/.env.example`):
- `VITE_API_BASE_URL=https://your-backend.onrender.com/api/v1`
- `VITE_WS_URL=wss://your-backend.onrender.com/ws/live`

*(Note: **Cloudflare Pages** only hosts your static React website — it does not automatically open a tunnel to your home Wi-Fi.)*

#### Step 5: Stream Your Live Phone Camera via Laptop Tunnel
Because Render runs outside your home/station Wi-Fi, it cannot reach private LAN IPs like `192.168.1.100:8080` directly. Whenever you want to stream live video:
1. Start the **IP Webcam** app on your phone (connected to your Wi-Fi). Note the IP displayed on screen, e.g., `http://192.168.1.100:8080`.
2. On your **laptop** (on the same Wi-Fi), open PowerShell and run a tunnel (keep this terminal window open):
   ```powershell
   # Option A: Cloudflare Tunnel (no account required for quick tunnels)
   cloudflared tunnel --url http://192.168.1.100:8080

   # Option B: ngrok
   ngrok http http://192.168.1.100:8080
   ```
3. Copy the public HTTPS URL printed in your terminal (for example, `https://bright-river-stone-owl.trycloudflare.com` or `https://a1b2-203-0-113-45.ngrok-free.app`) and append `/video`:
   ```text
   https://bright-river-stone-owl.trycloudflare.com/video
   ```
4. Open your **Cloudflare Pages** dashboard (`https://your-app.pages.dev`), sign in, navigate to **Zones**, paste that `https://.../video` URL into **TUNNEL / SOURCE URL**, and click **Connect**.
   - Render starts streaming from `https://.../video`, runs detection/tracking, and streams the annotated MJPEG feed and WebSocket alerts back to your browser — no Render redeploy needed when your temporary tunnel URL changes.

#### Render Free Tier Optimizations (512 MB RAM / 0.1 CPU)
To keep live IP camera inference stable inside Render's 512 MB RAM and 0.1 CPU limits:
- **2-Model ONNX Pipeline**: ByteTrack tracking runs directly on `pose.onnx` (`self.pose_model.track(...)`) alongside `Crowd.onnx`, eliminating the redundant `yolov8n.pt` model and saving ~150-200 MB RAM.
- **640px Frame Downscaling**: Incoming HTTP MJPEG / RTSP frames (such as 1080p phone streams) are automatically downscaled to a max width of `640px` before inference.
- **CPU Thread Caps**: `backend/main.py` sets `OMP_NUM_THREADS=1` and `OPENBLAS_NUM_THREADS=1` before loading ML libraries, and `_inference_loop` throttles frames to prevent CPU starvation of FastAPI `/health` checks.

### Camera Stream Sources
Set `camera.default.url` in `backend/resources/application.properties` (or pass a URL via the Live Stream console):
- **Local webcam / USB camera**: `camera.default.url=0`
- **Localhost video stream**: `camera.default.url=http://localhost:8080/video`
- **Phone IP Camera (same Wi-Fi/hotspot)**: `camera.default.url=http://192.168.x.x:8080/video`
- **RTSP / IP Camera**: `camera.default.url=rtsp://admin:password@192.168.1.100:554/h264`

---

## Default Sign-In Credentials

On startup, `seed_initial_data()` automatically creates a default administrator account if it does not exist:

- **Username / Email**: `admin` (or `admin@metrosafety.internal`)
- **Password**: `admin123`

You can also register new operator accounts from the **First Time / Sign Up** tab on `/login`.

---

## Dashboard Pages

- **`/` (`Dashboard.tsx`)**: Station overview KPIs (monitored cameras, active alerts, system uptime, last incident), occupancy trend chart, monitored zone cards, and recent alerts feed.
- **`/zones` (`Zones.tsx`)**: Live annotated video stream feed, camera source controls, real-time Crowd Density Telemetry (`Persons`, `Heads`, `Density`), `Active Track IDs` panel, and zone threshold configuration.
- **`/alerts` (`Alerts.tsx`)**: Filterable incident table with severity pills, confidence scores, alert acknowledgment, and false-alarm marking.
- **`/analytics` (`Analytics.tsx`)**: Historical telemetry trends (`Live Person Count`, `Falls Detected`, `Cumulative Alerts`) powered by 5-second snapshots.
- **`/settings` (`Settings.tsx`)**: Alarm acoustics, telemetry stream status, camera mapping, and engine parameters.
- **`/login` (`Login.tsx`)**: Operator Sign In and Sign Up console.

---

## API & WebSocket Reference

All REST endpoints are prefixed with `/api/v1` unless noted:

| Domain | Endpoints | Description |
| :--- | :--- | :--- |
| **Health** | `GET /health` | Service status, app version, active DB driver |
| **Auth** | `POST /api/v1/auth/login`, `POST /api/v1/auth/register`, `GET /api/v1/auth/profile`, `GET /api/v1/auth/me` | JWT login, registration, and operator profile |
| **Zones** | `GET /api/v1/zones`, `POST /api/v1/zones`, `PATCH /api/v1/zones/{zone_id}/occupancy` | Station zone management and occupancy updates |
| **Cameras** | `GET /api/v1/cameras`, `GET /api/v1/cameras/{camera_id}`, `POST /api/v1/cameras` | Camera registry and stream metadata |
| **Streams** | `POST /api/v1/streams/{camera_id}/start`, `POST /api/v1/streams/{camera_id}/stop`, `GET /api/v1/streams/{camera_id}/feed` | Start/stop vision pipeline and serve live MJPEG feed |
| **Telemetry** | `GET /api/v1/telemetry/{camera_id}/live`, `GET /api/v1/telemetry/{camera_id}/history` | Live crowd/head counts, active Track IDs, and historical ledger |
| **Alerts** | `GET /api/v1/alerts`, `POST /api/v1/alerts/{alert_id}/acknowledge`, `POST /api/v1/alerts/{alert_id}/false-alarm` | Alert listing and operator triage actions |
| **Metrics** | `GET /api/v1/metrics/summary`, `GET /api/v1/metrics/history`, `GET /api/v1/metrics/zone/{zone_id}` | Aggregated station metrics and zone history |
| **WebSocket** | `WS /ws/live`, `WS /ws`, `WS /api/v1/ws/live` | Real-time telemetry and incident event stream |

---

## Telemetry Database Lifecycle

- **`crowd_density`**: Live snapshot per camera (`person_count`, `head_count`, `density_value`, `density_level`), upserted every 5 seconds (or on count change).
- **`fall_tracks`**: Ephemeral active track status (`camera_id`, `track_id`, `status`, `confidence`). Automatically cleared (`DELETE FROM fall_tracks WHERE camera_id = ?`) when a camera stream stops.
- **`detection_histories`**: Persistent time-series ledger (`person_count`, `head_count`, `density_value`, `fall_count`, `alerts_sent`) appended every 5 seconds for analytics charts and retained across stream restarts.
- **`alerts`**: Persistent alert log triggered only on `NOT_FALL` to `FALL` state transitions to prevent duplicate per-frame alert spam.
