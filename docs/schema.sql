-- Skema Database PhyloAlign Web
-- Kompatibel dengan SQLite 3 dan PostgreSQL

PRAGMA foreign_keys = ON;

-- 1. Tabel Proyek Analisis
CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title VARCHAR(150) NOT NULL DEFAULT 'Analisis Filogenetik 16S rRNA',
    gene_marker VARCHAR(50) DEFAULT '16S rRNA',
    distance_model VARCHAR(30) NOT NULL DEFAULT 'p-distance', -- 'p-distance' | 'kimura_2p'
    tree_method VARCHAR(20) NOT NULL DEFAULT 'NJ',            -- 'NJ' | 'UPGMA'
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabel Sekuens DNA (Isolat Uji & Spesies Pembanding)
CREATE TABLE IF NOT EXISTS sequences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL,
    taxon_name VARCHAR(150) NOT NULL,
    accession_number VARCHAR(50),
    is_sample_isolate BOOLEAN NOT NULL DEFAULT 0,             -- 1 = Isolat Uji, 0 = Spesies Pembanding
    raw_sequence TEXT NOT NULL,
    aligned_sequence TEXT,                                    -- Terisi setelah proses MSA
    sequence_length INTEGER NOT NULL,
    display_order INTEGER DEFAULT 0,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- 3. Tabel Hasil Komputasi Pohon & Matriks
CREATE TABLE IF NOT EXISTS analysis_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER UNIQUE NOT NULL,
    newick_tree TEXT NOT NULL,                                -- Struktur pohon format Newick (.nwk)
    tree_json TEXT NOT NULL,                                  -- Koordinat & hierarki node untuk renderer SVG
    similarity_matrix_json TEXT NOT NULL,                     -- Matriks persentase kemiripan (%)
    distance_matrix_json TEXT NOT NULL,                       -- Matriks jarak evolusi mentah
    alignment_length INTEGER NOT NULL,
    conserved_sites INTEGER NOT NULL DEFAULT 0,
    variable_sites INTEGER NOT NULL DEFAULT 0,
    computed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- Indeks untuk mempercepat kueri berdasarkan proyek
CREATE INDEX IF NOT EXISTS idx_sequences_project_id ON sequences(project_id);
CREATE INDEX IF NOT EXISTS idx_analysis_project_id ON analysis_results(project_id);
