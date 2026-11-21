"""Configuración local; las credenciales nunca se envían al navegador."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    cookie_secure: bool = False
    allowed_origins: list[str] = [
        "http://localhost:4200",
        "http://127.0.0.1:4200",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost",
        "https://localhost",
        "capacitor://localhost",
    ]
    mongodb_uri: str = "mongodb://127.0.0.1:27017"
    mongodb_database: str = "cacao"
    storage_dir: Path = Path(__file__).resolve().parents[1] / "storage" / "images"
    vision_model_path: Path | None = None

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
