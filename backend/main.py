"""FastAPI REST API for PhyloAlign Web."""

from __future__ import annotations

from contextlib import asynccontextmanager
import os
from pathlib import Path
import sys
import time
from typing import Any

from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import database
from bio_engine import (
    BioEngineError,
    FastaValidationError,
    _compute_nearest_neighbors,
    parse_fasta,
    run_phylogenetic_analysis,
)
from sample_data import get_sample_dataset


@asynccontextmanager
async def lifespan(_app: FastAPI):
    database.init_db()
    yield


app = FastAPI(
    title="PhyloAlign Web API",
    description=(
        "REST API untuk penyejajaran sekuens DNA (MSA), kalkulasi matriks jarak genetik "
        "(p-distance & Kimura 2-Parameter), serta rekonstruksi pohon filogenetik (NJ & UPGMA)."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

_cors_env = os.environ.get("CORS_ORIGINS", "").strip()
_cors_origins = [o.strip() for o in _cors_env.split(",") if o.strip()] if _cors_env else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SequenceInput(BaseModel):
    taxon_name: str = Field(..., min_length=1, max_length=150)
    raw_sequence: str = Field(..., min_length=1)
    is_sample_isolate: bool = False
    accession_number: str | None = None
    display_order: int | None = None


class AnalyzeRequest(BaseModel):
    sequences: list[SequenceInput] | None = None
    fasta_text: str | None = None
    sample_taxa: list[str] | None = None
    distance_model: str = "p-distance"
    tree_method: str = "NJ"
    project_id: int | None = None
    project_title: str = "Analisis Filogenetik 16S rRNA"
    gene_marker: str = "16S rRNA"
    save_project: bool = True


class ProjectUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=150)
    gene_marker: str | None = Field(default=None, max_length=50)
    distance_model: str | None = None
    tree_method: str | None = None


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "PhyloAlign Web API"}


@app.get("/api/sample-data")
def sample_data() -> dict[str, Any]:
    """Return built-in 16S rRNA simulation dataset (Streptomyces & Bacillus + 5 isolates)."""
    return get_sample_dataset()


@app.post("/api/parse-fasta")
async def api_parse_fasta(request: Request) -> dict[str, Any]:
    """Parse and validate Multi-FASTA from JSON body or multipart form upload."""
    content_type = request.headers.get("content-type", "").lower()
    fasta_text: str | None = None

    if "application/json" in content_type:
        try:
            payload = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Payload JSON tidak valid: {exc}") from exc
        if isinstance(payload, dict):
            raw_val = payload.get("fasta_text")
            if isinstance(raw_val, str):
                fasta_text = raw_val
    elif "multipart/form-data" in content_type or "application/x-www-form-urlencoded" in content_type:
        form = await request.form()
        uploaded = form.get("file")
        if isinstance(uploaded, UploadFile) or (hasattr(uploaded, "read") and callable(uploaded.read)):
            raw_bytes = await uploaded.read()
            try:
                fasta_text = raw_bytes.decode("utf-8")
            except UnicodeDecodeError:
                fasta_text = raw_bytes.decode("latin-1")
        elif isinstance(form.get("fasta_text"), str):
            fasta_text = str(form.get("fasta_text"))
    else:
        raw_bytes = await request.body()
        if raw_bytes:
            fasta_text = raw_bytes.decode("utf-8", errors="replace")

    if fasta_text is None:
        raise HTTPException(
            status_code=400,
            detail="Harap kirimkan file FASTA ('file') atau teks FASTA ('fasta_text').",
        )

    try:
        sequences = parse_fasta(fasta_text)
    except FastaValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "total_sequences": len(sequences),
        "sequences": sequences,
    }


@app.post("/api/analyze")
def api_analyze(payload: AnalyzeRequest) -> dict[str, Any]:
    """Run progressive star MSA, distance/identity matrix computation, and NJ/UPGMA tree building."""
    start = time.perf_counter()

    seq_items: list[dict[str, Any]]
    if payload.sequences is not None and len(payload.sequences) > 0:
        seq_items = [item.model_dump() for item in payload.sequences]
    elif payload.fasta_text:
        try:
            parsed = parse_fasta(payload.fasta_text)
        except FastaValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        sample_set = {name.strip().casefold() for name in (payload.sample_taxa or [])}
        seq_items = []
        for item in parsed:
            item["is_sample_isolate"] = item["taxon_name"].casefold() in sample_set
            seq_items.append(item)
    else:
        raise HTTPException(
            status_code=400,
            detail="Kirimkan daftar 'sequences' atau 'fasta_text' untuk dianalisis.",
        )

    try:
        result = run_phylogenetic_analysis(
            seq_items,
            distance_model=payload.distance_model,
            tree_method=payload.tree_method,
        )
    except BioEngineError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    project_id: int | None = None
    project_title = payload.project_title.strip() or "Analisis Filogenetik 16S rRNA"

    if payload.save_project:
        database.init_db()
        if payload.project_id is not None:
            existing = database.get_project(payload.project_id)
            if existing is None:
                raise HTTPException(
                    status_code=404,
                    detail=f"Proyek dengan id={payload.project_id} tidak ditemukan.",
                )
            project = database.update_project(
                payload.project_id,
                title=project_title,
                gene_marker=payload.gene_marker,
                distance_model=result["distance_model"],
                tree_method=result["tree_method"],
            )
            assert project is not None
            project_id = project["id"]
        else:
            project = database.create_project(
                title=project_title,
                gene_marker=payload.gene_marker,
                distance_model=result["distance_model"],
                tree_method=result["tree_method"],
            )
            project_id = project["id"]

        database.replace_sequences(project_id, result["aligned_sequences"])
        database.save_analysis_result(
            project_id,
            newick_tree=result["newick_tree"],
            tree_data=result["tree"],
            similarity_matrix=result["similarity_matrix"],
            distance_matrix=result["distance_matrix"],
            alignment_length=result["alignment_length"],
            conserved_sites=result["conserved_sites"],
            variable_sites=result["variable_sites"],
        )

    elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
    return {
        "project_id": project_id,
        "project_title": project_title,
        "gene_marker": payload.gene_marker,
        "elapsed_ms": elapsed_ms,
        **result,
    }


@app.get("/api/projects")
def api_list_projects(limit: int = 50) -> dict[str, Any]:
    database.init_db()
    return {"projects": database.list_projects(limit=limit)}


@app.get("/api/projects/{project_id}")
def api_get_project(project_id: int) -> dict[str, Any]:
    database.init_db()
    data = database.get_project_full(project_id)
    if data is None:
        raise HTTPException(status_code=404, detail=f"Proyek dengan id={project_id} tidak ditemukan.")
    analysis = data.get("analysis_result")
    sequences = data.get("sequences") or []
    if analysis and sequences:
        analysis["nearest_neighbors"] = _compute_nearest_neighbors(
            sequences,
            analysis["similarity_matrix"]["values"],
            analysis["distance_matrix"]["values"],
        )
    return data


@app.patch("/api/projects/{project_id}")
def api_update_project(project_id: int, payload: ProjectUpdateRequest) -> dict[str, Any]:
    database.init_db()
    updated = database.update_project(
        project_id,
        title=payload.title,
        gene_marker=payload.gene_marker,
        distance_model=payload.distance_model,
        tree_method=payload.tree_method,
    )
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Proyek dengan id={project_id} tidak ditemukan.")
    return {"project": updated}


@app.delete("/api/projects/{project_id}")
def api_delete_project(project_id: int) -> dict[str, Any]:
    database.init_db()
    deleted = database.delete_project(project_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Proyek dengan id={project_id} tidak ditemukan.")
    return {"deleted": True, "project_id": project_id}


# --- Static Frontend Serving (Single-Container Production Mode) ---

FRONTEND_DIST_DIR = BACKEND_DIR.parent / "frontend" / "dist"
_ASSETS_DIR = FRONTEND_DIST_DIR / "assets"

if _ASSETS_DIR.is_dir():
    app.mount("/assets", StaticFiles(directory=str(_ASSETS_DIR)), name="frontend-assets")


@app.get("/", include_in_schema=False)
@app.get("/{full_path:path}", include_in_schema=False)
def serve_frontend(full_path: str = "") -> FileResponse:
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Endpoint API tidak ditemukan.")

    index_file = FRONTEND_DIST_DIR / "index.html"
    if not index_file.is_file():
        raise HTTPException(
            status_code=404,
            detail="Frontend build (frontend/dist) tidak ditemukan. Jalankan `npm run build` di folder frontend/.",
        )

    dist_root = FRONTEND_DIST_DIR.resolve()
    if full_path:
        candidate = (FRONTEND_DIST_DIR / full_path).resolve()
        if candidate.is_relative_to(dist_root) and candidate.is_file():
            return FileResponse(str(candidate))

    return FileResponse(str(index_file))
