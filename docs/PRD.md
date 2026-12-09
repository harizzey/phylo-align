# Product Requirements Document (PRD): PhyloAlign Web

## 1. Ringkasan Produk
**PhyloAlign Web** adalah aplikasi web bioinformatika untuk melakukan penyejajaran sekuens DNA (*Multiple Sequence Alignment* / MSA), menghitung matriks jarak genetik dan kemiripan antar spesies, serta merekonstruksi dan memvisualisasikan pohon filogenetik/kladogram berbasis metode *Neighbor-Joining* (NJ) secara otomatis. Aplikasi ini dirancang sebagai alternatif modern berbasis web yang ringkas bagi alur kerja standar perangkat lunak desktop seperti MEGA X.

## 2. Latar Belakang & Masalah
Dalam penelitian mikrobiologi dan bioteknologi (seperti identifikasi bakteri menggunakan gen penanda 16S rRNA), karakterisasi morfologi sering kali tidak mampu membedakan isolat yang berkerabat dekat (*politomi*). Analisis molekuler memerlukan proses penyejajaran sekuens DNA dari isolat uji bersama spesies pembanding dari database (GenBank), lalu mengelompokkannya ke dalam kladogram. Proses ini kerap terkendala oleh antarmuka perangkat lunak desktop yang kaku, kebutuhan konfigurasi manual pada setiap tahap, serta hasil grafik yang kurang siap untuk publikasi laporan ilmiah.

## 3. Target Pengguna
* **Mahasiswa & Praktikan:** Membutuhkan alat bantu visual yang intuitif untuk memahami alur penyejajaran DNA dan pembentukan kladogram dalam praktikum mikrobiologi/genetika.
* **Asisten Praktikum & Peneliti:** Membutuhkan sistem cepat untuk memverifikasi kekerabatan taksonomi isolat bakteri dan mengekspor diagram kladogram resolusi tinggi untuk laporan maupun jurnal.

## 4. Lingkup Fitur Utama (MVP)
1. **Manajemen Input Sekuens (Multi-FASTA):** Unggah file `.fasta`/`.fa` atau tempel langsung teks sekuens, dilengkapi dengan *dataset* simulasi bawaan (16S rRNA *Streptomyces* & *Bacillus*).
2. **Penandaan Isolat Sampel (*Sample Tagging*):** Pengguna dapat menandai takson mana yang merupakan isolat hasil penelitian (uji) dan mana yang merupakan spesies pembanding (*reference*).
3. **Mesin *Multiple Sequence Alignment* (MSA):** Penyejajaran otomatis seluruh basa DNA (A, T, C, G) dengan penyisipan *gap* (`-`) yang optimal.
4. **Kalkulasi Matriks Jarak & Kemiripan:** Perhitungan jarak evolusi (*p-distance* dan *Kimura 2-Parameter*) serta tabel persentase identitas antar pasangan sekuens.
5. **Rekonstruksi & Visualisasi Kladogram Interaktif:** Pembentukan pohon *Neighbor-Joining* dan *UPGMA* dengan tampilan siku-siku (*rectangular cladogram*), penyorotan otomatis pada isolat sampel, serta opsi peralihan antara mode *Cladogram* (rata kanan) dan *Phylogram* (proporsional jarak mutasi).
6. **Ekspor Data & Publikasi:** Unduh kladogram dalam format vektor `.svg`, gambar beresolusi tinggi `.png`, serta struktur pohon standar `.nwk` (Newick).

## 5. Alur Kerja Pengguna (*User Journey*)
1. Pengguna membuka aplikasi dan membuat proyek baru atau memuat data sampel.
2. Pengguna mengunggah file Multi-FASTA yang berisi gabungan DNA isolat uji dan spesies pembanding.
3. Sistem memvalidasi format FASTA dan menampilkan daftar takson di panel kiri; pengguna mencentang takson yang berstatus **Isolat Sampel**.
4. Pengguna memilih model jarak evolusi (*p-distance* / *K2P*) dan metode pohon (*Neighbor-Joining* / *UPGMA*), lalu menekan tombol **Jalankan Analisis**.
5. Sistem menampilkan hasil pada tiga tab utama: **Kladogram**, **Alignment Viewer**, dan **Matriks Kemiripan**.
6. Pengguna menyesuaikan tampilan kladogram (ukuran huruf, jarak antar cabang, mode tampilan) dan mengekspor hasilnya ke SVG/PNG untuk dimasukkan ke dalam dokumen laporan.

## 6. Kriteria Keberhasilan
* Seluruh proses mulai dari unggah FASTA hingga terendernya kladogram berjalan dalam waktu kurang dari 3 detik untuk hingga 50 sekuens (panjang ~1.500 bp).
* Hasil kladogram memisahkan kelompok genus dan spesies secara akurat sesuai standar perhitungan *Neighbor-Joining* Biopython.
* File ekspor `.svg` dan `.png` memiliki teks yang tajam, label isolat uji yang kontras, serta penulisan nama spesies ilmiah yang mengikuti kaidah taksonomi (*italic*).
