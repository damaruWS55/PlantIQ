FROM python:3.12-slim AS api
COPY --from=ghcr.io/astral-sh/uv:0.12.13 /uv /bin/uv
WORKDIR /app
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1 PLANTIQ_WEATHER_DIR=/data
RUN useradd --create-home --uid 10001 worker && mkdir /data /home/worker/.prefect && chown worker:worker /data /home/worker/.prefect
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --no-install-project --link-mode=copy
COPY src/ src/
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --no-editable --link-mode=copy
USER worker
CMD ["uvicorn", "plantiq.api:create_app", "--factory", "--host", "0.0.0.0", "--port", "8100", "--no-proxy-headers"]

FROM api AS demo
COPY alembic.ini demo_bootstrap.py ./
COPY migrations/ migrations/
CMD ["python", "demo_bootstrap.py"]

FROM api AS pipeline
USER root
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --no-editable --extra pipeline --link-mode=copy
COPY pipelines/ pipelines/
ENV PREFECT_SERVER_ANALYTICS_ENABLED=false PREFECT_HOME=/home/worker/.prefect PYTHONPATH=/app PREFECT_SERVER_UI_ENABLED=false
USER worker
CMD ["python", "-m", "pipelines.weather", "--serve"]
