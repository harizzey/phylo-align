# Rencana Eksekusi & Tasks (Antigravity Execution Plan)

Dokumen ini berisi urutan langkah eksekusi yang harus dijalankan oleh agen di **Antigravity** untuk membangun aplikasi **PhyloAlign Web** dari awal hingga siap digunakan.

---

## Fase 1: Inisialisasi Struktur & Backend Bioinformatika (FastAPI + Biopython)

- [x] **Task 1.1: Setup Lingkungan Backend**
  - Buat folder `backend/` dan file `backend/requirements.txt` berisi: `fastapi`, `uvicorn`, `biopython`, `numpy`, `pydantic`, `python-multipart`.
  - Instal seluruh dependensi ke dalam *virtual environment* Python.
- [x] **Task 1.2: Implementasi Database (`backend/database.py`)**
  - Inisialisasi koneksi SQLite (`phyloalign.db`) dan jalankan DDL dari `docs/schema.sql`.
  - Buat fungsi CRUD untuk menyimpan proyek, daftar sekuens, dan hasil analisis.
- [x] **Task 1.3: Bangun Mesin Bioinformatika (`backend/bio_engine.py`)**
  - Buat parser & validator Multi-FASTA yang memeriksa standar kode nukleotida IUPAC dan menolak duplikasi nama takson.
  - Implementasikan fungsi **Multiple Sequence Alignment (MSA)** berbasis Python murni (menggunakan `Bio.Align.PairwiseAligner` dengan strategi *progressive star alignment* terhadap sekuens pusat/konsensus) sehingga berjalan 100% lintas platform tanpa *executable* eksternal.
  - Implementasikan perhitungan matriks jarak (`p-distance` dan `Kimura 2-Parameter`) serta matriks persentase identitas (`% identity`).
  - Bangun pohon filogenetik menggunakan `Bio.Phylo.TreeConstruction.DistanceTreeConstructor` (`nj` dan `upgma`).
  - Konversi objek pohon Biopython menjadi struktur JSON berhierarki (mencakup nama takson, status `is_sample_isolate`, panjang cabang, kedalaman simpul, serta koordinat Y daun) dan string format **Newick**.
- [x] **Task 1.4: Bangun API Endpoints & Dataset Contoh (`backend/main.py`)**
  - `POST /api/parse-fasta`: Memvalidasi teks/file FASTA dan mengembalikan daftar takson awal.
  - `POST /api/analyze`: Menerima daftar sekuens, status `is_sample_isolate`, `distance_model`, dan `tree_method`, lalu mengembalikan hasil alignment, matriks kemiripan, Newick, dan data pohon JSON.
  - `GET /api/sample-data`: Menyediakan data simulasi 16S rRNA yang terdiri dari **Isolat 47, Isolat 56, Isolat 58, Isolat 65, Isolat M1** bersama spesies pembanding genus *Streptomyces* (*S. tritolerans*, *S. tendae*, *S. lateritius*, *S. griseorubens*, *S. euryhalinus*, *S. durhamensis*, *S. broussonetiae*) dan *Bacillus* (*B. rugosus*, *B. cabrialesii*, *B. stercoris*).

---

## Fase 2: Frontend & UI/UX (React + Vite + Tailwind + Skill `impeccable`)

> **Instruksi Khusus UI/UX:** Panggil dan gunakan ***skill* `impeccable`** sebelum menulis kode komponen antarmuka di folder `frontend/` agar desain mengikuti standar estetika ilmiah pada `docs/design.md`.

- [x] **Task 2.1: Inisialisasi Proyek Frontend**
  - Buat proyek React + Vite di folder `frontend/` dengan Tailwind CSS dan ikon `lucide-react`.
  - Konfigurasikan token warna dan font (`Inter` dan `JetBrains Mono`) sesuai `docs/design.md`.
- [x] **Task 2.2: Sidebar Input & Manajemen Takson (`SidebarInput.jsx`)**
  - Bangun area unggah file `.fasta` (*drag-and-drop*), *textarea* input sekuens, tombol **"Muat Data Contoh (16S rRNA)"**, serta daftar ceklis interaktif untuk menandai **Isolat Sampel**.
  - Tambahkan pemilih `Model Jarak` dan `Metode Pohon` beserta tombol aksi utama.
- [x] **Task 2.3: Renderer Kladogram SVG Interaktif (`CladogramViewer.jsx`)**
  - Bangun komponen berbasis **SVG murni** yang menggambar garis cabang siku-siku (*orthogonal paths*).
  - Implementasikan *toggle* antara mode **Kladogram** (semua ujung daun sejajar di kanan dengan garis pemandu tipis) dan mode **Filogram** (panjang cabang proporsional terhadap jarak mutasi).
  - Terapkan penyorotan otomatis: label `is_sample_isolate = true` ditampilkan dengan **Bold** dan warna aksen kontras (`#D92D20`), sementara spesies pembanding ditampilkan dengan *Italic* (`#001B3D`).
  - Tambahkan kontrol pengaturan ukuran font, spasi vertikal antar cabang, serta fungsi **Export SVG**, **Export PNG** (konversi SVG ke Canvas resolusi 3x), dan **Export Newick (.nwk)**.
- [x] **Task 2.4: Sequence Alignment & Similarity Matrix (`AlignmentViewer.jsx` & `SimilarityMatrix.jsx`)**
  - Bangun penampil kesejajaran DNA dengan kode warna nukleotida (`A, T, C, G, -`), indikator posisi basa, dan filter sorotan situs mutasi.
  - Bangun tabel matriks kemiripan (`%`) dengan gradasi warna sel (*heatmap*) dan ringkasan pasangan spesies terdekat untuk setiap isolat.

---

## Fase 3: Integrasi, Pengujian & Verifikasi

- [ ] **Task 3.1: Uji End-to-End**
  - Jalankan server *backend* (`uvicorn main:app --reload`) dan *frontend* (`npm run dev`).
  - Muat data dari `/api/sample-data`, jalankan analisis, dan pastikan kladogram memisahkan kelompok *Streptomyces* dan *Bacillus* dengan akurat (Isolat M1 mengelompok dengan *B. stercoris*, Isolat 47 dengan *S. durhamensis*).
- [ ] **Task 3.2: Verifikasi Ekspor Grafik**
  - Uji unduhan file `.svg` dan `.png` untuk memastikan seluruh gaya CSS tertanam di dalam SVG sehingga tidak ada teks atau garis yang hilang saat dibuka di luar browser.
