"""ASGI entrypoint for the hosted PlantIQ API."""

from plantiq.api import create_app

app = create_app()
