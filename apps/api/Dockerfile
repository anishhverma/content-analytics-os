# syntax=docker/dockerfile:1.7
# Multi-stage Dockerfile for the FastAPI API and Celery worker.
# Use `--target dev` for local development with hot-reload.
# Use `--target prod` for production deploys (Railway).

# -------- Base ------------------------------------------------------------
FROM python:3.12-slim AS base

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

# Install uv (fast Python package manager)
COPY --from=ghcr.io/astral-sh/uv:0.5.4 /uv /uvx /bin/

# System deps: build essentials for compiling cryptography/asyncpg if needed
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy dependency manifests first for layer caching
COPY pyproject.toml uv.lock* ./

# -------- Dev -------------------------------------------------------------
FROM base AS dev

# Install dev + runtime dependencies
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-install-project || uv sync --no-install-project

# Source code mounted as volume in dev — no COPY here
ENV PATH="/app/.venv/bin:$PATH"

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]

# -------- Prod ------------------------------------------------------------
FROM base AS prod

# Production: install only runtime dependencies, no dev tools
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --no-dev --no-install-project || uv sync --no-dev --no-install-project

# Copy source code
COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./

ENV PATH="/app/.venv/bin:$PATH"

# Run as non-root
RUN useradd --create-home --shell /bin/bash app && chown -R app:app /app
USER app

EXPOSE 8000

# Use uvicorn with multiple workers in production. Railway sets PORT.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 2"]
