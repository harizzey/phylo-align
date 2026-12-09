# Spesifikasi UI/UX & Desain Antarmuka (Design System)

> **Catatan Eksekusi Agen:** Saat mengimplementasikan antarmuka pengguna (UI/UX) pada tahap *frontend*, panggil dan terapkan ***skill* `impeccable`** untuk memastikan kualitas tata letak, presisi tipografi ilmiah, hierarki visual, serta interaksi mikro yang rapi dan profesional.

## 1. Filosofi Visual
**Clean Scientific Workspace** — Antarmuka dirancang dengan estetika laboratorium digital yang presisi, datar (*flat*), bersih, dan bebas dekorasi berlebihan. Fokus utama diletakkan pada keterbacaan struktur percabangan kladogram dan matriks nukleotida agar hasil tangkapan layar maupun ekspor gambar langsung memenuhi standar publikasi akademik.

## 2. Sistem Warna (*Color Tokens*)
* **Kanvas Utama & Kladogram:** `#FFFFFF` (Putih murni untuk latar belakang pohon agar siap cetak/publikasi).
* **Panel Kontrol & Sidebar:** `#F8FAFC` (*Slate 50*) dengan garis batas tipis `#E2E8F0` (`1px solid`).
* **Teks Utama & Garis Pohon:** `#001B3D` (*Deep Navy* — memberikan kontras tajam dan profesional dibandingkan hitam pekat).
* **Aksen Primer & Aksi Utama:** `#0065E1` (*Cobalt Blue* — tombol "Jalankan Analisis" dan indikator tab aktif).
* **Penyorotan Isolat Sampel (Kladogram):** `#D92D20` (*Crimson Red*) atau `#047857` (*Emerald*) dengan bobot huruf `700` (**Bold**) agar isolat uji langsung menonjol di antara spesies pembanding.
* **Kode Warna Basa DNA (*Alignment Viewer*):**
  * **Adenin (`A`):** Latar `#DCFCE7`, Teks `#166534`
  * **Timin (`T`):** Latar `#FEE2E2`, Teks `#991B1B`
  * **Sitosin (`C`):** Latar `#DBEAFE`, Teks `#1E40AF`
  * **Guanin (`G`):** Latar `#FEF3C7`, Teks `#92400E`
  * **Gap (`-`):** Latar `#F1F5F9`, Teks `#64748B`

## 3. Tipografi
* **UI & Navigasi:** `Inter` atau `Plus Jakarta Sans` (ukuran dasar `14px`, hierarki judul tegas).
* **Label Takson & Kladogram:** `Inter` (`13px`–`15px`) dengan dukungan otomatis format *Italic* untuk nama spesies pembanding dan **Bold** untuk label isolat sampel.
* **Sekuens DNA & Matriks Angka:** `JetBrains Mono` atau `Fira Code` (`12px`–`13px`, *tabular numerals*) agar setiap posisi kolom basa sejajar sempurna secara vertikal.

## 4. Tata Letak Aplikasi (3 Zona Kerja)

### A. Header Bar (Tinggi: `56px`)
* **Kiri:** Logo & Judul Proyek (`PhyloAlign` + input nama proyek yang dapat diedit langsung).
* **Kanan:** Tombol **"Muat Data Contoh (16S rRNA)"** dan tombol ekspor cepat (**Export SVG**, **Export PNG**, **Export Newick**).

### B. Sidebar Kiri — Panel Data & Parameter (Lebar: `320px`)
1. **Input Sekuens:** Area unggah file `.fasta`/`.fa` (*drag-and-drop*) serta *textarea* untuk menempelkan sekuens mentah secara langsung.
2. **Daftar Takson & Penanda Isolat:** Daftar interaktif setiap sekuens yang terdeteksi. Setiap baris memiliki *checkbox* atau *toggle pill* **"Isolat Uji"** untuk menandai sampel penelitian.
3. **Konfigurasi Analisis:**
   * *Dropdown* Model Jarak: `p-distance` / `Kimura 2-Parameter (K2P)`.
   * *Dropdown* Metode Pohon: `Neighbor-Joining (NJ)` / `UPGMA`.
   * Tombol aksi penuh: **"Jalankan Analisis Filogenetik"**.

### C. Area Kerja Utama — Kanvas Multi-Tab
1. **Tab 1: Kladogram (Visualisasi Pohon SVG)**
   * **Toolbar Kanvas:** *Segmented control* untuk memilih mode **Kladogram (Rata Kanan)** vs **Filogram (Jarak Mutasi)**, *slider* tinggi jarak antar cabang (*Vertical Spacing*), *slider* ukuran teks label, serta opsi tampilkan/sembunyikan nilai panjang cabang.
   * **Kanvas SVG Interaktif:** Merender garis siku-siku (*orthogonal branches*) dengan sudut tajam (`stroke-width: 2px`, warna `#001B3D`), garis putus-putus halus pemandu menuju label daun pada mode kladogram, dan *hover tooltip* pada setiap simpul (*node*).
2. **Tab 2: Sequence Alignment Viewer**
   * Tampilan matriks horizontal yang dapat digulir (*scrollable*) dengan penggaris indeks posisi basa di bagian atas (`1, 10, 20, ...`), penanda situs lestari (`*`), serta filter untuk menyoroti hanya kolom yang mengalami mutasi/perbedaan basa.
3. **Tab 3: Matriks Kemiripan (% Identity)**
   * Tabel matriks simetris yang menampilkan persentase kemiripan antar seluruh pasangan sekuens dengan gradasi latar lembut (*heatmap*) untuk memudahkan identifikasi pasangan spesies terdekat bagi setiap isolat.

### D. Bilah Ringkasan Statistik (Bagian Bawah Kanvas)
Menampilkan metrik ringkas hasil komputasi: **Total Sekuens**, **Panjang Alignment (bp)**, **Situs Lestari (*Conserved*)**, **Situs Variabel**, serta ringkasan **Kekerabatan Terdekat** untuk setiap isolat yang ditandai.
