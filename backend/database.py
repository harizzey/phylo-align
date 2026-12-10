"""Database layer for PhyloAlign Web using SQLite and docs/schema.sql."""

from __future__ import annotations

from contextlib import contextmanager
import json
import os
from pathlib import Path
import sqlite3
from typing import Any, Iterator

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
DEFAULT_DB_PATH = BASE_DIR / "phyloalign.db"
SCHEMA_PATH = PROJECT_ROOT / "docs" / "schema.sql"


def _resolve_db_path(db_path: Path | str | None = None) -> Path:
    if db_path is not None:
        return Path(db_path)
    env_path = os.environ.get("PHYLOALIGN_DB_PATH")
    if env_path:
        return Path(env_path)
    if os.environ.get("VERCEL"):
        return Path("/tmp/phyloalign.db")
    return DEFAULT_DB_PATH


@contextmanager
def get_connection(db_path: Path | str | None = None) -> Iterator[sqlite3.Connection]:
    """Yield a configured SQLite connection with foreign keys enabled."""
    resolved = _resolve_db_path(db_path)
    resolved.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(resolved, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


_FALLBACK_SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title VARCHAR(150) NOT NULL DEFAULT 'Analisis Filogenetik 16S rRNA',
    gene_marker VARCHAR(50) DEFAULT '16S rRNA',
    distance_model VARCHAR(30) NOT NULL DEFAULT 'p-distance',
    tree_method VARCHAR(20) NOT NULL DEFAULT 'NJ',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sequences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    taxon_name VARCHAR(150) NOT NULL,
    accession_number VARCHAR(50),
    is_sample_isolate BOOLEAN NOT NULL DEFAULT 0,
    raw_sequence TEXT NOT NULL,
    aligned_sequence TEXT,
    sequence_length INTEGER NOT NULL,
    display_order INTEGER DEFAULT 0,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS analysis_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER UNIQUE NOT NULL,
    newick_tree TEXT NOT NULL,
    tree_json TEXT NOT NULL,
    similarity_matrix_json TEXT NOT NULL,
    distance_matrix_json TEXT NOT NULL,
    alignment_length INTEGER NOT NULL,
    conserved_sites INTEGER NOT NULL DEFAULT 0,
    variable_sites INTEGER NOT NULL DEFAULT 0,
    computed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sequences_project_id ON sequences(project_id);
CREATE INDEX IF NOT EXISTS idx_analysis_project_id ON analysis_results(project_id);
"""


def init_db(db_path: Path | str | None = None) -> Path:
    """Initialize SQLite database using DDL from docs/schema.sql (with embedded fallback)."""
    resolved = _resolve_db_path(db_path)
    schema_sql = (
        SCHEMA_PATH.read_text(encoding="utf-8")
        if SCHEMA_PATH.exists()
        else _FALLBACK_SCHEMA_SQL
    )
    with get_connection(resolved) as conn:
        conn.executescript(schema_sql)
    return resolved


def _row_to_project(row: sqlite3.Row) -> dict[str, Any]:
    return dict(row)


def _row_to_sequence(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["is_sample_isolate"] = bool(data["is_sample_isolate"])
    return data


def _row_to_analysis_result(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["tree"] = json.loads(data.pop("tree_json"))
    data["similarity_matrix"] = json.loads(data.pop("similarity_matrix_json"))
    data["distance_matrix"] = json.loads(data.pop("distance_matrix_json"))
    return data


# --- Projects CRUD ---


def create_project(
    title: str = "Analisis Filogenetik 16S rRNA",
    gene_marker: str = "16S rRNA",
    distance_model: str = "p-distance",
    tree_method: str = "NJ",
    db_path: Path | str | None = None,
) -> dict[str, Any]:
    with get_connection(db_path) as conn:
        cursor = conn.execute(
            """
            INSERT INTO projects (title, gene_marker, distance_model, tree_method)
            VALUES (?, ?, ?, ?)
            """,
            (title, gene_marker, distance_model, tree_method),
        )
        project_id = cursor.lastrowid
        row = conn.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,),
        ).fetchone()
    return _row_to_project(row)


def get_project(
    project_id: int,
    db_path: Path | str | None = None,
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,),
        ).fetchone()
    return _row_to_project(row) if row is not None else None


def list_projects(
    limit: int = 50,
    db_path: Path | str | None = None,
) -> list[dict[str, Any]]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT p.*,
                   (SELECT COUNT(*) FROM sequences s WHERE s.project_id = p.id) AS sequence_count,
                   (SELECT COUNT(*) FROM analysis_results a WHERE a.project_id = p.id) AS has_analysis
            FROM projects p
            ORDER BY p.updated_at DESC, p.id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    result = []
    for row in rows:
        item = _row_to_project(row)
        item["has_analysis"] = bool(item["has_analysis"])
        result.append(item)
    return result


def update_project(
    project_id: int,
    *,
    title: str | None = None,
    gene_marker: str | None = None,
    distance_model: str | None = None,
    tree_method: str | None = None,
    db_path: Path | str | None = None,
) -> dict[str, Any] | None:
    updates: list[str] = []
    params: list[Any] = []

    if title is not None:
        updates.append("title = ?")
        params.append(title)
    if gene_marker is not None:
        updates.append("gene_marker = ?")
        params.append(gene_marker)
    if distance_model is not None:
        updates.append("distance_model = ?")
        params.append(distance_model)
    if tree_method is not None:
        updates.append("tree_method = ?")
        params.append(tree_method)

    if not updates:
        return get_project(project_id, db_path=db_path)

    updates.append("updated_at = CURRENT_TIMESTAMP")
    params.append(project_id)

    with get_connection(db_path) as conn:
        cursor = conn.execute(
            f"UPDATE projects SET {', '.join(updates)} WHERE id = ?",
            params,
        )
        if cursor.rowcount == 0:
            return None
        row = conn.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,),
        ).fetchone()
    return _row_to_project(row) if row is not None else None


def delete_project(
    project_id: int,
    db_path: Path | str | None = None,
) -> bool:
    with get_connection(db_path) as conn:
        cursor = conn.execute(
            "DELETE FROM projects WHERE id = ?",
            (project_id,),
        )
        return cursor.rowcount > 0


# --- Sequences CRUD ---


def add_sequence(
    project_id: int,
    taxon_name: str,
    raw_sequence: str,
    *,
    accession_number: str | None = None,
    is_sample_isolate: bool = False,
    aligned_sequence: str | None = None,
    display_order: int = 0,
    db_path: Path | str | None = None,
) -> dict[str, Any]:
    seq_len = len(raw_sequence)
    with get_connection(db_path) as conn:
        cursor = conn.execute(
            """
            INSERT INTO sequences (
                project_id, taxon_name, accession_number, is_sample_isolate,
                raw_sequence, aligned_sequence, sequence_length, display_order
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project_id,
                taxon_name,
                accession_number,
                1 if is_sample_isolate else 0,
                raw_sequence,
                aligned_sequence,
                seq_len,
                display_order,
            ),
        )
        seq_id = cursor.lastrowid
        row = conn.execute(
            "SELECT * FROM sequences WHERE id = ?",
            (seq_id,),
        ).fetchone()
    return _row_to_sequence(row)


def replace_sequences(
    project_id: int,
    sequences: list[dict[str, Any]],
    db_path: Path | str | None = None,
) -> list[dict[str, Any]]:
    with get_connection(db_path) as conn:
        conn.execute("DELETE FROM sequences WHERE project_id = ?", (project_id,))
        for idx, seq in enumerate(sequences):
            raw_seq = seq["raw_sequence"]
            conn.execute(
                """
                INSERT INTO sequences (
                    project_id, taxon_name, accession_number, is_sample_isolate,
                    raw_sequence, aligned_sequence, sequence_length, display_order
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    project_id,
                    seq["taxon_name"],
                    seq.get("accession_number"),
                    1 if seq.get("is_sample_isolate", False) else 0,
                    raw_seq,
                    seq.get("aligned_sequence"),
                    seq.get("sequence_length", len(raw_seq)),
                    seq.get("display_order", idx),
                ),
            )
        conn.execute(
            "UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (project_id,),
        )
        rows = conn.execute(
            """
            SELECT * FROM sequences
            WHERE project_id = ?
            ORDER BY display_order ASC, id ASC
            """,
            (project_id,),
        ).fetchall()
    return [_row_to_sequence(row) for row in rows]


def get_sequences(
    project_id: int,
    db_path: Path | str | None = None,
) -> list[dict[str, Any]]:
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT * FROM sequences
            WHERE project_id = ?
            ORDER BY display_order ASC, id ASC
            """,
            (project_id,),
        ).fetchall()
    return [_row_to_sequence(row) for row in rows]


def update_sequence_alignment(
    project_id: int,
    aligned_by_taxon: dict[str, str],
    db_path: Path | str | None = None,
) -> int:
    updated = 0
    with get_connection(db_path) as conn:
        for taxon_name, aligned_seq in aligned_by_taxon.items():
            cursor = conn.execute(
                """
                UPDATE sequences
                SET aligned_sequence = ?
                WHERE project_id = ? AND taxon_name = ?
                """,
                (aligned_seq, project_id, taxon_name),
            )
            updated += cursor.rowcount
        conn.execute(
            "UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (project_id,),
        )
    return updated


# --- Analysis Results CRUD ---


def save_analysis_result(
    project_id: int,
    *,
    newick_tree: str,
    tree_data: dict[str, Any],
    similarity_matrix: dict[str, Any],
    distance_matrix: dict[str, Any],
    alignment_length: int,
    conserved_sites: int = 0,
    variable_sites: int = 0,
    db_path: Path | str | None = None,
) -> dict[str, Any]:
    tree_json = json.dumps(tree_data, ensure_ascii=False)
    similarity_json = json.dumps(similarity_matrix, ensure_ascii=False)
    distance_json = json.dumps(distance_matrix, ensure_ascii=False)

    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO analysis_results (
                project_id, newick_tree, tree_json,
                similarity_matrix_json, distance_matrix_json,
                alignment_length, conserved_sites, variable_sites
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(project_id) DO UPDATE SET
                newick_tree = excluded.newick_tree,
                tree_json = excluded.tree_json,
                similarity_matrix_json = excluded.similarity_matrix_json,
                distance_matrix_json = excluded.distance_matrix_json,
                alignment_length = excluded.alignment_length,
                conserved_sites = excluded.conserved_sites,
                variable_sites = excluded.variable_sites,
                computed_at = CURRENT_TIMESTAMP
            """,
            (
                project_id,
                newick_tree,
                tree_json,
                similarity_json,
                distance_json,
                alignment_length,
                conserved_sites,
                variable_sites,
            ),
        )
        conn.execute(
            "UPDATE projects SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (project_id,),
        )
        row = conn.execute(
            "SELECT * FROM analysis_results WHERE project_id = ?",
            (project_id,),
        ).fetchone()
    return _row_to_analysis_result(row)


def get_analysis_result(
    project_id: int,
    db_path: Path | str | None = None,
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM analysis_results WHERE project_id = ?",
            (project_id,),
        ).fetchone()
    return _row_to_analysis_result(row) if row is not None else None


def get_project_full(
    project_id: int,
    db_path: Path | str | None = None,
) -> dict[str, Any] | None:
    project = get_project(project_id, db_path=db_path)
    if project is None:
        return None
    return {
        "project": project,
        "sequences": get_sequences(project_id, db_path=db_path),
        "analysis_result": get_analysis_result(project_id, db_path=db_path),
    }
