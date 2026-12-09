# Spesifikasi Teknis & Standarisasi (Requirements)

## 1. Standarisasi Bioinformatika & Data
* **Format Input Sekuens:** Standar **FASTA** (`>Header_Takson` diikuti baris sekuens nukleotida tanpa spasi).
* **Standar Kode Nukleotida (IUPAC):** Mendukung basa standar (`A`, `T`, `C`, `G`), karakter *gap* (`-`), serta karakter ambiguitas IUPAC (`N`, `R`, `Y`, `S`, `W`, `K`, `M`, `B`, `D`, `H`, `V`). Karakter tidak valid wajib ditolak saat validasi.
* **Model Jarak Evolusi (*Evolutionary Distance*):**
  * `p-distance`: Proporsi situs nukleotida yang berbeda antara dua sekuens yang telah disejajarkan.
  * `kimura_2p` (*Kimura 2-Parameter*): Model standar analisis 16S rRNA yang membedakan laju mutasi transisi ($A \leftrightarrow G$, $C \leftrightarrow T$) dan transversi.
* **Metode Rekonstruksi Pohon:**
  * *Neighbor-Joining* (NJ) sebagai metode utama (setara dengan kladogram NJ MEGA X).
  * *UPGMA* (*Unweighted Pair Group Method with Arithmetic Mean*) sebagai metode opsional.
* **Format Pertukaran Pohon:** Standar **Newick** (`.nwk`) dengan dukungan panjang cabang (*branch length*).

## 2. Spesifikasi Fungsional (Format EARS)

### Modul Input & Validasi
* **REQ-01:** *WHEN* pengguna mengunggah file FASTA atau menempelkan teks sekuens, *THE SYSTEM SHALL* memvalidasi bahwa terdapat minimal 3 sekuens unik, memastikan tidak ada duplikasi nama takson, dan membersihkan spasi atau karakter baris baru yang tidak perlu.
* **REQ-02:** *IF* input mengandung karakter di luar standar IUPAC atau memiliki kurang dari 3 sekuens, *THEN THE SYSTEM SHALL* menampilkan pesan kesalahan yang spesifik beserta nomor baris atau nama header yang bermasalah.

### Modul Penyejajaran & Komputasi Filogenetik
* **REQ-03:** *WHEN* pengguna memicu perintah analisis, *THE SYSTEM SHALL* mengeksekusi algoritma *Multiple Sequence Alignment* (MSA) berbasis Python murni (`Bio.Align.PairwiseAligner` dengan pendekatan *progressive star alignment*) sehingga seluruh sekuens memiliki panjang karakter yang seragam.
* **REQ-04:** *WHEN* proses MSA selesai, *THE SYSTEM SHALL* menghitung matriks jarak berpasangan (*pairwise distance*) dan matriks persentase kemiripan (*identity percentage*) untuk seluruh pasangan takson.
* **REQ-05:** *WHEN* matriks jarak tersedia, *THE SYSTEM SHALL* membangun struktur pohon filogenetik menggunakan `Bio.Phylo.TreeConstruction` dan mengonversinya menjadi format Newick serta objek koordinat JSON untuk kebutuhan rendering UI.

### Modul Visualisasi & Ekspor
* **REQ-06:** *WHEN* merender kladogram, *THE SYSTEM SHALL* membedakan tipografi label secara otomatis: **Isolat Sampel** ditampilkan dengan huruf tebal (**Bold**) dan warna aksen kontras, sedangkan **Spesies Pembanding** ditampilkan dengan gaya miring (*Italic*) sesuai kaidah tata nama binomial.
* **REQ-07:** *THE SYSTEM SHALL* menyediakan kontrol pengalih (*toggle*) antara mode **Kladogram** (semua ujung cabang daun diratakan sejajar di sisi kanan) dan mode **Filogram** (panjang cabang horizontal digambar proporsional terhadap nilai jarak evolusi).
* **REQ-08:** *WHEN* pengguna mengklik tombol unduh, *THE SYSTEM SHALL* mengekspor kanvas pohon menjadi file `.svg` vektor yang berdiri sendiri (*self-contained styling*) atau file raster `.png` beresolusi tinggi (minimal 300 DPI / skala 3x).

## 3. Spesifikasi Non-Fungsional & Arsitektur
* **Kompatibilitas Eksekusi Lokal:** *Backend* harus berjalan mandiri menggunakan Python 3.10+ dan pustaka **Biopython** tanpa bergantung pada instalasi *binary* eksternal OS (seperti `clustalw2.exe` atau `muscle.exe`) agar bebas hambatan saat dieksekusi di Antigravity.
* **Kinerja:** Waktu komputasi untuk 15 sekuens 16S rRNA (~1.500 bp) tidak boleh melebihi 2 detik.
* **API Contract:** Komunikasi antara *frontend* (React) dan *backend* (FastAPI) menggunakan JSON melalui REST API dengan dokumentasi otomatis OpenAPI (`/docs`).
