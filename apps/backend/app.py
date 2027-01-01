"""ASGI entrypoint for the hosted PlantIQ API."""

from pathlib import Path

from plantiq.api import create_app
from plantiq.config import Settings

settings = Settings()
if "weather_dir" not in settings.model_fields_set:
    settings = settings.model_copy(update={"weather_dir": Path(__file__).parent / "annual_weather"})
app = create_app(settings)
