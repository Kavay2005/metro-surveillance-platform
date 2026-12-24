import os
from functools import lru_cache
from typing import List, Union
from pydantic import Field, AliasChoices
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    # Application Info
    app_name: str = Field(
        default="metroplatform",
        validation_alias=AliasChoices("app.name", "PROJECT_NAME", "APP_NAME")
    )
    app_version: str = Field(
        default="1.0.0",
        validation_alias=AliasChoices("app.version", "APP_VERSION")
    )
    api_v1_str: str = "/api/v1"

    # Server Configuration
    server_host: str = Field(
        default="0.0.0.0",
        validation_alias=AliasChoices("server.host", "SERVER_HOST")
    )
    server_port: int = Field(
        default=8000,
        validation_alias=AliasChoices("PORT", "SERVER_PORT", "server.port")
    )

    # Database Configuration (Raw SQL)
    db_driver: str = Field(
        default="mysql",
        validation_alias=AliasChoices("DB_DRIVER", "db.driver")
    )
    db_url: str = Field(
        default="",
        validation_alias=AliasChoices("DB_URL", "DATABASE_URL", "db.url")
    )
    db_host: str = Field(
        default="",
        validation_alias=AliasChoices("DB_HOST", "TIDB_HOST", "db.host")
    )
    db_port: int = Field(
        default=3306,
        validation_alias=AliasChoices("DB_PORT", "TIDB_PORT", "db.port")
    )
    db_user: str = Field(
        default="",
        validation_alias=AliasChoices("DB_USER", "TIDB_USER", "db.user")
    )
    db_password: str = Field(
        default="",
        validation_alias=AliasChoices("DB_PASSWORD", "TIDB_PASSWORD", "db.password")
    )
    db_name: str = Field(
        default="metro_safety",
        validation_alias=AliasChoices("DB_NAME", "TIDB_DATABASE", "db.name")
    )
    db_pool_min: int = Field(
        default=2,
        validation_alias=AliasChoices("DB_POOL_MIN", "db.pool.min_size")
    )
    db_pool_max: int = Field(
        default=10,
        validation_alias=AliasChoices("DB_POOL_MAX", "db.pool.max_size")
    )
    db_pool_pre_ping: bool = Field(
        default=True,
        validation_alias=AliasChoices("DB_POOL_PRE_PING", "db.pool.pre_ping")
    )
    db_pool_ping_idle_seconds: int = Field(
        default=30,
        validation_alias=AliasChoices("DB_POOL_PING_IDLE_SECONDS", "db.pool.ping_idle_seconds")
    )
    db_pool_recycle_seconds: int = Field(
        default=280,
        validation_alias=AliasChoices("DB_POOL_RECYCLE_SECONDS", "db.pool.recycle_seconds")
    )
    db_pool_timeout_seconds: int = Field(
        default=10,
        validation_alias=AliasChoices("DB_POOL_TIMEOUT_SECONDS", "db.pool.timeout_seconds")
    )
    db_tls_enabled: bool = Field(
        default=False,
        validation_alias=AliasChoices("DB_TLS_ENABLED", "db.tls_enabled")
    )
    db_tls_ca: str = Field(
        default="",
        validation_alias=AliasChoices("DB_TLS_CA", "db.tls_ca")
    )
    db_allow_sqlite_fallback: bool = Field(
        default=True,
        validation_alias=AliasChoices("DB_ALLOW_SQLITE_FALLBACK", "db.allow_sqlite_fallback")
    )

    # Live camera access and storage protection
    camera_config_encryption_key: str = Field(
        default="",
        validation_alias=AliasChoices("CAMERA_CONFIG_ENCRYPTION_KEY", "camera.config_encryption_key")
    )
    allow_private_camera_sources: bool = Field(
        default=False,
        validation_alias=AliasChoices("ALLOW_PRIVATE_CAMERA_SOURCES", "camera.allow_private_sources")
    )
    stream_start_timeout_seconds: int = Field(
        default=25,
        validation_alias=AliasChoices("STREAM_START_TIMEOUT_SECONDS", "camera.start_timeout_seconds")
    )
    cf_access_client_id: str = Field(
        default="",
        validation_alias=AliasChoices("CF_ACCESS_CLIENT_ID", "cloudflare.access_client_id")
    )
    cf_access_client_secret: str = Field(
        default="",
        validation_alias=AliasChoices("CF_ACCESS_CLIENT_SECRET", "cloudflare.access_client_secret")
    )

    # Initial administrator delivery through Resend
    resend_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("RESEND_API_KEY", "resend.api_key")
    )
    resend_from_email: str = Field(
        default="Metro Platform <onboarding@resend.dev>",
        validation_alias=AliasChoices("RESEND_FROM_EMAIL", "resend.from_email")
    )
    initial_admin_email: str = Field(
        default="",
        validation_alias=AliasChoices("INITIAL_ADMIN_EMAIL", "auth.initial_admin_email")
    )
    initial_admin_bootstrap_key: str = Field(
        default="",
        validation_alias=AliasChoices("INITIAL_ADMIN_BOOTSTRAP_KEY", "auth.initial_admin_bootstrap_key")
    )
    initial_admin_temp_password_hours: int = Field(
        default=24,
        validation_alias=AliasChoices("INITIAL_ADMIN_TEMP_PASSWORD_HOURS", "auth.initial_admin_temp_password_hours")
    )

    # Security & JWT Configuration
    jwt_secret: str = Field(
        default="",
        validation_alias=AliasChoices("SECRET_KEY", "security.jwt.secret", "jwt.secret")
    )
    jwt_algorithm: str = Field(
        default="HS256",
        validation_alias=AliasChoices("JWT_ALGORITHM", "security.jwt.algorithm")
    )
    jwt_expiration_minutes: int = Field(
        default=1440,
        validation_alias=AliasChoices("ACCESS_TOKEN_EXPIRE_MINUTES", "security.jwt.expiration_minutes")
    )

    # CORS
    frontend_url: str = Field(
        default="http://localhost:5173",
        validation_alias=AliasChoices("FRONTEND_URL", "frontend.url")
    )
    cors_allowed_origins: Union[str, List[str]] = Field(
        default="http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000,http://127.0.0.1:5173",
        validation_alias=AliasChoices("CORS_ORIGINS", "cors.allowed_origins")
    )
    cors_allowed_origin_regex: str = Field(
        default=r"https://.*\.(pages\.dev|workers\.dev|hf\.space)",
        validation_alias=AliasChoices("CORS_ORIGIN_REGEX", "cors.allowed_origin_regex")
    )

    # AI Vision & Logic Engine Rules
    fall_confirmation_frames: int = 3
    alert_debounce_seconds: int = 60
    occupancy_smoothing_alpha: float = 0.3
    warning_threshold_ratio: float = 0.70
    critical_threshold_ratio: float = 0.90
    simulator_update_interval_seconds: float = 2.0

    # ML Models & ByteTrack Paths
    ml_crowd_model_path: str = Field(
        default="ml/crowd_detection/weights/Crowd.onnx",
        validation_alias=AliasChoices("ml.crowd.model_path", "ML_CROWD_MODEL_PATH")
    )
    ml_crowd_data_yaml: str = Field(
        default="ml/crowd_detection/data.yaml",
        validation_alias=AliasChoices("ml.crowd.data_yaml", "ML_CROWD_DATA_YAML")
    )
    ml_fall_model_path: str = Field(
        default="ml/fall_pose/weights/pose.onnx",
        validation_alias=AliasChoices("ml.fall.model_path", "ML_FALL_MODEL_PATH")
    )
    ml_fall_data_yaml: str = Field(
        default="ml/fall_pose/data.yaml",
        validation_alias=AliasChoices("ml.fall.data_yaml", "ML_FALL_DATA_YAML")
    )
    ml_tracker_config_path: str = Field(
        default="ml/trackers/bytetrack.yaml",
        validation_alias=AliasChoices("ml.tracker.config_path", "ML_TRACKER_CONFIG_PATH")
    )
    ml_confidence_threshold: float = Field(
        default=0.30,
        validation_alias=AliasChoices("ml.confidence_threshold", "ML_CONFIDENCE_THRESHOLD")
    )
    ml_fall_aspect_ratio_threshold: float = Field(
        default=1.25,
        validation_alias=AliasChoices("ml.fall.aspect_ratio_threshold", "ML_FALL_ASPECT_RATIO_THRESHOLD")
    )
    ml_db_sync_interval_seconds: int = Field(
        default=5,
        validation_alias=AliasChoices("ml.db_sync_interval_seconds", "ML_DB_SYNC_INTERVAL_SECONDS")
    )
    camera_default_name: str = Field(
        default="Platform 1 - Phone IP Cam",
        validation_alias=AliasChoices("camera.default.name", "CAMERA_DEFAULT_NAME")
    )
    camera_default_url: str = Field(
        default="",
        validation_alias=AliasChoices("CAMERA_DEFAULT_URL", "camera.default.url")
    )
    camera_default_capacity: int = Field(
        default=50,
        validation_alias=AliasChoices("CAMERA_DEFAULT_CAPACITY", "camera.default.capacity")
    )
    camera_auto_start: bool = Field(
        default=False,
        validation_alias=AliasChoices("CAMERA_AUTO_START", "camera.auto_start")
    )
    hf_repo_id: str = Field(
        default="",
        validation_alias=AliasChoices("HF_REPO_ID", "hf.repo_id")
    )
    hf_token: str = Field(
        default="",
        validation_alias=AliasChoices("HF_TOKEN", "hf.token")
    )
    hf_model_revision: str = Field(
        default="main",
        validation_alias=AliasChoices("HF_MODEL_REVISION", "hf.model_revision")
    )


    # Backwards-compatibility properties for existing code references
    @property
    def PROJECT_NAME(self) -> str:
        return self.app_name

    @property
    def API_V1_STR(self) -> str:
        return self.api_v1_str

    @property
    def SECRET_KEY(self) -> str:
        return self.jwt_secret

    @property
    def ACCESS_TOKEN_EXPIRE_MINUTES(self) -> int:
        return self.jwt_expiration_minutes

    @property
    def BACKEND_CORS_ORIGINS(self) -> List[str]:
        origins: List[str] = []
        if self.frontend_url and self.frontend_url.strip():
            origins.append(self.frontend_url.strip().rstrip("/"))
        raw = self.cors_allowed_origins if isinstance(self.cors_allowed_origins, list) else self.cors_allowed_origins.split(",")
        for o in raw:
            cleaned = o.strip().rstrip("/")
            if cleaned and cleaned not in origins:
                origins.append(cleaned)
        return origins

    @property
    def FALL_CONFIRMATION_FRAMES(self) -> int:
        return self.fall_confirmation_frames

    @property
    def ALERT_DEBOUNCE_SECONDS(self) -> int:
        return self.alert_debounce_seconds

    @property
    def OCCUPANCY_SMOOTHING_ALPHA(self) -> float:
        return self.occupancy_smoothing_alpha

    @property
    def WARNING_THRESHOLD_RATIO(self) -> float:
        return self.warning_threshold_ratio

    @property
    def CRITICAL_THRESHOLD_RATIO(self) -> float:
        return self.critical_threshold_ratio

    @property
    def SIMULATOR_UPDATE_INTERVAL_SECONDS(self) -> float:
        return self.simulator_update_interval_seconds

    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(__file__), "..", "..", "resources", "application.properties"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

@lru_cache
def get_settings() -> Settings:
    return Settings()

settings = get_settings()
