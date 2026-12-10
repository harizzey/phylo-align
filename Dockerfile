# Multi-stage Dockerfile for PhyloAlign Web (Hugging Face Spaces & Render ready)

# --- Stage 1: Build React + Vite Frontend ---
FROM node:22-slim AS frontend-builder

WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- Stage 2: FastAPI + Biopython Runtime ---
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=7860

WORKDIR /app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY docs/schema.sql ./docs/schema.sql
COPY backend/ ./backend/
COPY --from=frontend-builder /build/frontend/dist ./frontend/dist

# Ensure non-root UID 1000 compatibility (required by Hugging Face Spaces)
RUN useradd -m -u 1000 appuser && chown -R appuser:appuser /app
USER 1000

EXPOSE 7860

CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
