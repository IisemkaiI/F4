from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Official Vatrushka"
    database_url: str = "sqlite+aiosqlite:///./lectory.db"
    redis_url: str = "redis://localhost:6379/0"
    cors_origins: str = "http://localhost:5173,http://localhost:8080"
    jwt_secret: str = "local-development-secret-change-before-deploying"
    access_token_minutes: int = 60 * 24 * 7
    admin_email: str = ""
    public_app_url: str = "http://localhost:5173"
    upload_directory: str = "/app/uploads"
    max_practice_attachment_bytes: int = 10 * 1024 * 1024
    db_pool_size: int = Field(default=10, ge=1, le=100)
    db_max_overflow: int = Field(default=10, ge=0, le=200)

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
