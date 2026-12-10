---
title: PhyloAlign
emoji: 🧬
colorFrom: blue
colorTo: green
sdk: docker
app_port: 7860
---

# PhyloAlign Web

Aplikasi web bioinformatika untuk melakukan **Multiple Sequence Alignment (MSA)** DNA berbasis Python murni (`Bio.Align.PairwiseAligner`), perhitungan matriks jarak evolusi (`p-distance` & `Kimura 2-Parameter`) serta persentase kemiripan (`% identity`), dan rekonstruksi serta visualisasi kladogram/filogram (`Neighbor-Joining` & `UPGMA`) dengan dukungan ekspor `.svg`, `.png` (resolusi 300 DPI / skala 3x), dan `.nwk` (Newick).

## Fitur Utama

- **Validasi Multi-FASTA & Standar IUPAC:** Memvalidasi minimal 3 sekuens unik, menolak duplikasi nama takson, serta mendukung basa standar (`A`, `T`, `C`, `G`), gap (`-`), dan kode ambiguitas IUPAC (`R`, `Y`, `S`, `W`, `K`, `M`, `B`, `D`, `H`, `V`, `N`).
- **Dataset Contoh 16S rRNA Bawaan:** Menyediakan dataset simulasi 15 taksa (*Isolat 47, 56, 58, 65, M1* bersama spesies pembanding *Streptomyces* dan *Bacillus*).
- **Kladogram & Filogram SVG Interaktif:**
  - *Toggle* antara mode **Kladogram (Rata Kanan)** dan **Filogram (Jarak Mutasi)** lengkap dengan *scale bar*.
  - Penyorotan otomatis **Isolat Uji** (**Bold**, aksen kontras) vs **Spesies Pembanding** (*Italic*).
  - Pengaturan jarak vertikal cabang, ukuran label, visibilitas panjang cabang, dan ekspor ke `.svg`, `.png` (300 DPI), serta `.nwk`.
- **Sequence Alignment Viewer & Matriks Kemiripan:** Penampil kesejajaran nukleotida dengan filter situs variabel/mutasi dan *heatmap* `% identity`.
- **Persistensi Proyek:** Menyimpan proyek, sekuens, dan hasil analisis menggunakan SQLite (`docs/schema.sql`).

## Menjalankan Secara Lokal

### Mode Pengembangan (Dev)
1. **Backend (FastAPI + Biopython):**
   ```bash
   cd backend
   python -m venv .venv
   # Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```
2. **Frontend (React + Vite):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Akses aplikasi di `http://127.0.0.1:5173` (request `/api` otomatis di-proxy ke `http://127.0.0.1:8000`).

### Mode Produksi (Satu Port)
```bash
cd frontend && npm run build && cd ..
uvicorn backend.main:app --host 0.0.0.0 --port 7860
```

## Deployment Docker (Hugging Face Spaces / Render)
Proyek ini dilengkapi `Dockerfile` multi-stage berbasis `python:3.12-slim` yang mem-build `frontend/dist` dan menjalankannya bersama backend FastAPI pada port `7860` (atau variabel lingkungan `$PORT` pada Render).
