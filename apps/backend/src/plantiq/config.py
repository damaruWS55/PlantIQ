from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

TOKEN_FACTORY = "https://api.tokenfactory.nebius.com/v1"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="PLANTIQ_", frozen=True)
    database_url: SecretStr
    weather_dir: Path = Path(".weather")
    processing_paused: bool = False
    google_client_id: str | None = None
    google_client_file: Path | None = None
    gmail_sender: str | None = None
    gmail_app_password: SecretStr | None = None
    origin: str = "http://127.0.0.1:3100"
    profile: Literal["standard", "hackathon"] = "standard"
    inference_url: str = TOKEN_FACTORY
    fallback_url: str | None = None

    @model_validator(mode="after")
    def check_policy(self) -> "Settings":
        url = urlsplit(self.origin)
        if url.scheme == "http" and url.hostname not in {"localhost", "127.0.0.1"}:
            raise ValueError("HTTP is limited to loopback")
        if (
            url.scheme not in {"http", "https"}
            or not url.hostname
            or url.username
            or self.origin != f"{url.scheme}://{url.netloc}"
        ):
            raise ValueError("Expected an origin without a path")
        if self.profile == "hackathon" and (
            self.inference_url != TOKEN_FACTORY or self.fallback_url is not None
        ):
            raise ValueError("Hackathon inference must use Token Factory directly")
        return self

    @property
    def secure(self) -> bool:
        return self.origin.startswith("https://")

    @property
    def cookie(self) -> str:
        return "__Host-plantiq" if self.secure else "plantiq_local"
