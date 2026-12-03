// Master checklist (Master_Test_Checklist_CNT_IT_APD.xlsx, sheet 'Test Cases Checklist'), copied here
// because *.xlsx is git-ignored. `no` matches the spreadsheet row number.
export const CHECKLIST = [
 {
  "no": 1,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Login",
  "scenario": "Login, Semua Tulisan Jelas, Semua Tombol, Card Yang Bisa di Klik Mengarah Sesuai"
 },
 {
  "no": 2,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Login",
  "scenario": "Login, Validasi Required, Validasi Email dan Password Salah, Loading, Dan Notif Berhasil Masuk"
 },
 {
  "no": 3,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Periode",
  "scenario": "Portal, Periode Check Required (Kode Tahun & Nama Periode Wajib Diisi), Modal Konfirmasi, Sukses Tambah (Buat Tenure Aktif Utama 2026/2027 'Kabinet Sinergi Teknologi', Pastikan Data Tambah di Database Terisi Semua dan Muncul di Portal)"
 },
 {
  "no": 4,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Periode",
  "scenario": "Portal, Periode Tambah Periode Pembanding/Arsip (Buat Tenure 2025/2026 'Kabinet Inovasi Mandiri', Status Arsip/Non-Aktif, Pastikan Tersimpan di Database)"
 },
 {
  "no": 5,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Periode",
  "scenario": "Portal, Periode Check Edit Modal (Label 'Nama Kepengurusan *' Konsisten 1:1 Strict), Required Toast, Sukses Edit (Pastikan Data Berubah di Database Terisi Semua dan Berubah di Portal tanpa Merusak Status)"
 },
 {
  "no": 6,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Periode",
  "scenario": "Portal, Periode Check Jadikan Aktif Hanya Satu Yang Aktif, Switch Aktif 2026 <-> 2025, Konfirmasi Hapus Modal (Tampilan Bersih di Light Theme, Proteksi Hapus Periode Aktif & Hapus Data Berelasi Berfungsi Normal)"
 },
 {
  "no": 7,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Periode",
  "scenario": "Portal, Periode Konfigurasi Role & Quota Jabatan per Tenure (Atur Kuota Ketua: 1, Wakil: 1, Sekretaris: 2, Bendahara: 2, Anggota; Kuota Terisolasi per Tenure)"
 },
 {
  "no": 8,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Periode",
  "scenario": "Portal, Periode Search, Filter Status (Aktif/Arsip), Pagination (6 item/hal), & Ekspor CSV Periode (Klik Tombol Ekspor CSV, Download 'daftar_periode_cnt_it_apd_*.csv', Buka di Excel Data Rapi)"
 },
 {
  "no": 9,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Departemen",
  "scenario": "Portal, Departemen Check Required, Modal Konfirmasi, Sukses Tambah (Input 'Departemen Solusi Digital' DTI, Pastikan Masuk Database & Muncul di Portal), Modal Edit Konsisten 1:1, Search & Filter"
 },
 {
  "no": 10,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Departemen",
  "scenario": "Portal, Departemen Ekspor CSV Struktur (Klik Tombol Ekspor CSV di Tab Departemen, Download Berkas 'daftar_departemen_cnt_it_apd_*.csv', Buka di Excel/Numbers, Format Kolom Rapi & Data Sesuai)"
 },
 {
  "no": 11,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Divisi",
  "scenario": "Portal, Divisi Check Required (Relasi Periode/Tenure), Modal Konfirmasi, Sukses Tambah (Input 'Divisi Software Engineering' Terhubung ke Periode 2026/2027), Modal Edit Konsisten 1:1 Strict"
 },
 {
  "no": 12,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Divisi",
  "scenario": "Portal, Divisi Search, Multi-Filter (Berdasarkan Periode & Status Rekrutmen Buka/Tutup), Pagination (8 item/hal), & Ekspor CSV Divisi (Download 'daftar_divisi_cnt_it_apd_*.csv')"
 },
 {
  "no": 13,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Divisi",
  "scenario": "Portal, Divisi Proteksi Hapus (Blokir Hapus jika Masih Memiliki Anggota / Event Terkait; Hapus Diizinkan jika Dependent Count = 0)"
 },
 {
  "no": 14,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Member",
  "scenario": "Portal, Member Check Required (Nama, Role, Divisi untuk Role Divisi, Foto HTTPS Valid), Validasi Nullable Field (NIM, Email, Sosmed Kosong Tidak Error/Null), Role Quota Guard (Cegah Tambah Member Melebihi Kuota Role)"
 },
 {
  "no": 15,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Member",
  "scenario": "Portal, Member Sukses Tambah (Simpan Anggota 'Budi Santoso' Terhubung ke Tenure Aktif 2026/2027, Pastikan Masuk Database & Muncul di Portal)"
 },
 {
  "no": 16,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Member",
  "scenario": "Portal, Member Check Edit Modal (Aturan Validasi 1:1 Strict Sama Persis dengan Form Tambah), Sukses Edit (Data Terupdate di DB & Portal)"
 },
 {
  "no": 17,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Member",
  "scenario": "Portal, Member Filter Berdasarkan Tenure (Uji Dropdown Pilih Tenure 2026 vs 2025 Memisahkan Anggota secara Akurat), Search, Filter Divisi, Pagination (12 item/halaman)"
 },
 {
  "no": 18,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Proker",
  "scenario": "Portal, Proker Check Required (Judul, Divisi, Tanggal Valid, RAB >= 0), Tambah Event dengan Fitur RSVP & Kuota 30 Peserta ('Workshop Cloud Computing Mandiri'), Tambah Event Non-RSVP, Modal Konfirmasi, Sukses Tambah (Masuk DB & Portal)"
 },
 {
  "no": 19,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Proker",
  "scenario": "Portal, Proker Check Edit Modal (1:1 Strict Rules Sama Persis Form Tambah), Sukses Edit tanpa Merusak Status RSVP & Kuota"
 },
 {
  "no": 20,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Proker",
  "scenario": "Portal, Proker Search, Multi-Filter (Kategori, Divisi, Status Mendatang/Berlangsung/Selesai), Pagination (8 item/halaman)"
 },
 {
  "no": 21,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Proker",
  "scenario": "Portal, Proker Ekspor CSV Data Hadir RSVP (Buka Modal Submissions Event Workshop Cloud, Klik Tombol Ekspor CSV, Download Berkas 'daftar_hadir_rsvp_cnt_it_apd_*.csv', Buka di Excel Rapi & Data Lengkap)"
 },
 {
  "no": 22,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Gallery",
  "scenario": "Portal, Gallery Check Required (Judul, Divisi, Deskripsi, Minimal 1 Foto HTTPS Valid), Tambah Album di Tenure Aktif 2026 ('Launching Website') & Tambah Album di Periode Arsip 2025 ('Hackathon 2025'), Modal Konfirmasi, Sukses Tambah"
 },
 {
  "no": 23,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Gallery",
  "scenario": "Portal, Gallery Check Edit Modal (1:1 Strict Rules), Sukses Edit, Search, Filter Divisi, Pagination (8 item/halaman)"
 },
 {
  "no": 24,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Form",
  "scenario": "Portal, Form Check Required (Judul, Kategori), Atur Status Buka, Deadline, dan Tambah Custom Fields ('Open Recruitment Panitia 2026'), Modal Konfirmasi, Sukses Tambah (Masuk DB & Portal)"
 },
 {
  "no": 25,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Form",
  "scenario": "Portal, Form Check Edit Modal (1:1 Strict Rules), Sukses Edit, Search, Filter Kategori & Status (Semua/Buka/Tutup), Pagination (6 item/halaman)"
 },
 {
  "no": 26,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Form",
  "scenario": "Portal, Form Submissions Ekspor CSV (Buka Tab Submissions Jawaban Form Oprec, Klik Tombol Ekspor CSV, Download 'data_pengisian_form_cnt_it_apd_*.csv', Kolom Jawaban Kustom Rapi)"
 },
 {
  "no": 27,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Form",
  "scenario": "Portal, Form Submissions Download File Berkas Lampiran (Pada Modal Detail Jawaban Pengunjung yang Mengunggah Dokumen/Foto, Klik Link Unduh Berkas, Pastikan File Terdownload Sesuai Nama Asli)"
 },
 {
  "no": 28,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Asset",
  "scenario": "Portal, Asset Check Required (Judul, Kategori, Tipe File, File URL), File Preview Berfungsi, Modal Konfirmasi, Sukses Tambah ('Logo Resmi CNT APD HD'), Modal Edit 1:1 Strict, Search, Filter Kategori, Pagination (8 item/halaman)"
 },
 {
  "no": 29,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: FAQ",
  "scenario": "Portal, FAQ Check Required (Kategori, Pertanyaan, Jawaban), Sukses Tambah FAQ Pendaftaran, Modal Edit 1:1 Strict, Search & Filter Kategori FAQ"
 },
 {
  "no": 30,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Kudos",
  "scenario": "Portal, Kudos Tambah Apresiasi dari Admin, Moderasi Status Kudos, Konfirmasi Hapus Kudos, Search, Filter Kategori, Pagination (10 item/halaman)"
 },
 {
  "no": 31,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Kudos",
  "scenario": "Portal, Kudos Ekspor CSV Rekap Apresiasi (Klik Tombol Ekspor CSV di Tab Kudos, Download Berkas 'laporan_kudos_cnt_it_apd_*.csv', Data Rapi di Excel)"
 },
 {
  "no": 32,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: Kudos",
  "scenario": "Portal, Aspirasi Ekspor CSV Rekap Ide/Aspirasi (Klik Tombol Ekspor CSV di Tab Aspirasi, Download Berkas 'laporan_aspirasi_cnt_it_apd_*.csv', Data Rapi di Excel)"
 },
 {
  "no": 33,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: System",
  "scenario": "Portal, Tombol Logout, Sync Data Modal Confirm, Restore Json Upload"
 },
 {
  "no": 34,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: System",
  "scenario": "Portal, Backup JSON Download (Klik Tombol Backup Data, File 'Backup_CNT_IT_APD_[tanggal].json' Berhasil Terunduh Berisi Salinan Database Lengkap)"
 },
 {
  "no": 35,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: System",
  "scenario": "Portal, Laporan PDF Eksekutif (Klik Tombol Laporan Analitik, Muncul Modal Preview Laporan, Klik Tombol Cetak / Simpan PDF, File PDF Rapi Sesuai Format Cetak)"
 },
 {
  "no": 36,
  "phase": "FASE 1: PORTAL ADMIN & MASTER DATA (KONDISI DATABASE NOL / GREENFIELD)",
  "category": "Portal: System",
  "scenario": "Portal, 6 Card Statistik Sesuai Data"
 },
 {
  "no": 37,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Global",
  "scenario": "Footer Nampak Jelas, Copyright 2027"
 },
 {
  "no": 38,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Global",
  "scenario": "Tombol Ganti Tema Berfungsi (Dark Mode & Light Mode Berjalan Mulus di Semua Halaman)"
 },
 {
  "no": 39,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Global",
  "scenario": "Tombol Cari Berfungsi, Search, Shortcut (Cmd+K / Ctrl+K), Navigasi Klik"
 },
 {
  "no": 40,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Global",
  "scenario": "Tombol Ganti Tahun Berfungsi (Switch Tenure 2026/2027 <-> 2025/2026 Mengubah Tampilan secara Dinamis)"
 },
 {
  "no": 41,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Global",
  "scenario": "Navigasi Semua Navbar Mengarah Sesuai, Mulai Dari Beranda Sampai Form"
 },
 {
  "no": 42,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Global",
  "scenario": "Home Banner Navigasi Sesuai dan Bisa di Close"
 },
 {
  "no": 43,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Beranda",
  "scenario": "Beranda, Semua Tulisan Jelas, Semua Tombol, Card Yang Bisa di Klik Mengarah Sesuai (Hero, Visi & Misi 100% Dinamis dari Tenure Aktif)"
 },
 {
  "no": 44,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Beranda",
  "scenario": "Beranda, Form Pertanyaan, Check Required, Modal Konfirmasi, Sukses Tambah (Pastikan Data Tambah di Database Terisi Semua dan Muncul di Portal)"
 },
 {
  "no": 45,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Beranda",
  "scenario": "Beranda, Form Pertanyaan, Tombol Kategori, dan Search Berfungsi"
 },
 {
  "no": 46,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Organigram",
  "scenario": "Organigram, Semua Tulisan Jelas, Semua Tombol, Card Yang Bisa di Klik Mengarah Sesuai"
 },
 {
  "no": 47,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Organigram",
  "scenario": "Organigram, Download Bagan Organisasi Berfungsi Sampai Ada di Folder Download dan Nampak Jelas (File 'Bagan_Organisasi_CNT_IT_APD_[periode].pdf' Terunduh via jsPDF)"
 },
 {
  "no": 48,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Organigram",
  "scenario": "Organigram, Test Searching dan Filtering"
 },
 {
  "no": 49,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Organigram",
  "scenario": "Organigram, Modal Member Memunculkan Data, Chat WA, Salin Nomor"
 },
 {
  "no": 50,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Organigram",
  "scenario": "Organigram, Modal Member Simpan Kontak .vcf (Klik Tombol 'Simpan Kontak (.vcf)', Berkas 'kontak-[nama].vcf' Berhasil Terunduh & Dapat Dibuka di Kontak Ponsel)"
 },
 {
  "no": 51,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Organigram",
  "scenario": "Organigram, Hubungi WA"
 },
 {
  "no": 52,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Proker",
  "scenario": "Proker, Semua Tulisan Jelas, Semua Tombol, Card Yang Bisa di Klik Mengarah Sesuai"
 },
 {
  "no": 53,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Proker",
  "scenario": "Proker, Bar Daftar Kartu, Cek Filter, Bar Kalender Cek Filter"
 },
 {
  "no": 54,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Proker",
  "scenario": "Proker, Card Daftar Kartu Pastikan Copy Link"
 },
 {
  "no": 55,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Proker",
  "scenario": "Proker, Card Daftar Kartu Klik RSVP, Modal Tampil, Copy Link, G-Calendar, Nav Hub Formulir"
 },
 {
  "no": 56,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Proker",
  "scenario": "Proker, Modal RSVP Simpan ke Outlook / Kalender (.ics) (Klik Tombol 'Simpan ke Outlook / Kalender (.ics)', Berkas '[judul_event].ics' Berhasil Terunduh & Sinkron ke Kalender)"
 },
 {
  "no": 57,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Proker",
  "scenario": "Proker, Card Daftar Kartu, Check Required, Modal Konfirmasi, Sukses Tambah (Pastikan Data Tambah di Database Terisi Semua dan Muncul di Portal dan Pastikan Konfirmasi Hadir di Modal dan Card, Kuota Berkurang Dinamis)"
 },
 {
  "no": 58,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Proker",
  "scenario": "Proker, Kalender Cek Filter, Cek Bulan Lalu, Bulan Ini, Bulan Depan"
 },
 {
  "no": 59,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Proker",
  "scenario": "Proker, Kalender Pastikan Kotak Tanggal Berisi Event dan Di Hover Memunculkan Modal RSVP"
 },
 {
  "no": 60,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Proker",
  "scenario": "Proker, Kalender Pastikan di Bawah Kalender Ada Rincian Event dan Memunculkan Modal"
 },
 {
  "no": 61,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Gallery",
  "scenario": "Gallery Kecil, Carousel Foto Kegiatan, Tes Kiri Kanan"
 },
 {
  "no": 62,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Gallery",
  "scenario": "Gallery Kecil, Download Foto (Klik Ikon Download pada Foto Carousel Kegiatan, File '.jpg' Berhasil Terunduh ke Folder Download)"
 },
 {
  "no": 63,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Gallery",
  "scenario": "Gallery Besar (Lightbox Modal Foto Penuh), Tes Kiri Kanan"
 },
 {
  "no": 64,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Gallery",
  "scenario": "Gallery Besar, Download Foto Resolusi Penuh (Klik Tombol Download di Modal Lightbox Penuh, Foto '.jpg' Berkualitas Tinggi Berhasil Terunduh)"
 },
 {
  "no": 65,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Gallery",
  "scenario": "Gallery Test Link Dokumentasi dan Magal"
 },
 {
  "no": 66,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Gallery",
  "scenario": "Gallery Test Klik Carousel Image"
 },
 {
  "no": 67,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Gallery",
  "scenario": "Gallery Test Filter dan Search (Uji Tab 'Periode Aktif' vs 'Semua Periode Lintas Tahun')"
 },
 {
  "no": 68,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Gallery",
  "scenario": "Gallery Test Klik Card"
 },
 {
  "no": 69,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Kudos",
  "scenario": "Kudos, Semua Tulisan Jelas, Semua Tombol, Card Yang Bisa di Klik Mengarah Sesuai"
 },
 {
  "no": 70,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Kudos",
  "scenario": "Kudos, Form Aspirasi dan Ide, Check Required, Modal Konfirmasi, Sukses Tambah (Pastikan Data Tambah di Database Terisi Semua dan Muncul di Portal dan Muncul di Papan Transparansi Test Kategori)"
 },
 {
  "no": 71,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Kudos",
  "scenario": "Kudos, Form Kudos, Check Required, Modal Konfirmasi, Sukses Tambah (Pastikan Data Tambah di Database Terisi Semua dan Muncul di Portal dan Muncul di Papan Apresiasi Test Like, Search dan Filter)"
 },
 {
  "no": 72,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Kudos",
  "scenario": "Kudos, Unduh Kartu Apresiasi (Klik Tombol 'Unduh Kartu' pada Apresiasi Kudos, File 'kudos-cnt-apd-[penerima].png' Berhasil Tergenerate & Terunduh Rapi via Canvas)"
 },
 {
  "no": 73,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Asset",
  "scenario": "Asset, Semua Tulisan Jelas, Semua Tombol, Card Yang Bisa di Klik Mengarah Sesuai"
 },
 {
  "no": 74,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Asset",
  "scenario": "Asset, Card Evolusi Default Auto Loop, Pastikan Bisa Manual"
 },
 {
  "no": 75,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Asset",
  "scenario": "Asset, Card Daftar Asset Pastikan Bisa Download dan Buka File (Klik Tombol Download pada Logo/Template, File Berhasil Terunduh Melalui Same-Origin Storage Tanpa Error 404)"
 },
 {
  "no": 76,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Asset",
  "scenario": "Asset, Pastikan Tag Kategori dan Search"
 },
 {
  "no": 77,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Form",
  "scenario": "Form, Semua Tulisan Jelas, Semua Tombol, Card Yang Bisa di Klik Mengarah Sesuai"
 },
 {
  "no": 78,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Form",
  "scenario": "Form, Card Form Bisa Copy Link"
 },
 {
  "no": 79,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Form",
  "scenario": "Form, Check Required, Modal Konfirmasi, Upload Lampiran Berkas (Opsional), Sukses Tambah (Pastikan Data Tambah di Database Terisi Semua dan Muncul di Portal)"
 },
 {
  "no": 80,
  "phase": "FASE 2: PUBLIC WEBSITE (HULU / USER-FACING)",
  "category": "Web: Form",
  "scenario": "Form, Cek Status Masukkan NIP Expected Data Dapat (Card Tracking Tetap Tersedia dan Berfungsi Meskipun Deadline Form Telah Lewat)"
 },
 {
  "no": 81,
  "phase": "FASE 3: CLOSING LOOP & DATA INTEGRITY (INTEGRASI PENUH)",
  "category": "Closing Loop",
  "scenario": "Sinkronisasi Pendaftaran RSVP ke Admin Portal (Data Peserta dari Form Proker Publik Masuk Lengkap di Tab Submissions)"
 },
 {
  "no": 82,
  "phase": "FASE 3: CLOSING LOOP & DATA INTEGRITY (INTEGRASI PENUH)",
  "category": "Closing Loop",
  "scenario": "Verifikasi Ekspor CSV Data Peserta RSVP (Unduh File CSV dari Portal, Buka di Excel/Numbers, Format Rapi, Nama & NIM Tidak Rusak/Corrupt)"
 },
 {
  "no": 83,
  "phase": "FASE 3: CLOSING LOOP & DATA INTEGRITY (INTEGRASI PENUH)",
  "category": "Closing Loop",
  "scenario": "Sinkronisasi Form Submissions ke Admin (Jawaban Form Publik Masuk dan Tercatat di Tab Submissions Portal Lengkap dengan File Lampirannya)"
 },
 {
  "no": 84,
  "phase": "FASE 3: CLOSING LOOP & DATA INTEGRITY (INTEGRASI PENUH)",
  "category": "Closing Loop",
  "scenario": "Sinkronisasi Kudos Publik ke Admin (Apresiasi dari Web Publik Masuk di Tab Kudos Portal Admin)"
 },
 {
  "no": 85,
  "phase": "FASE 3: CLOSING LOOP & DATA INTEGRITY (INTEGRASI PENUH)",
  "category": "Closing Loop",
  "scenario": "Proteksi Hapus Data Berelasi (Coba Hapus Tenure 2026/2027 atau Divisi yang Memiliki Data -> Sistem Menolak Penghapusan)"
 },
 {
  "no": 86,
  "phase": "FASE 3: CLOSING LOOP & DATA INTEGRITY (INTEGRASI PENUH)",
  "category": "Closing Loop",
  "scenario": "Hapus Data Bersih (Tenure Arsip 2025 setelah Data Kosong Berhasil Terhapus dari DB & Portal)"
 },
 {
  "no": 87,
  "phase": "FASE 3: CLOSING LOOP & DATA INTEGRITY (INTEGRASI PENUH)",
  "category": "Closing Loop",
  "scenario": "Verifikasi Integritas Data & Anti-Fallback (Hard Refresh Cmd+Shift+R / Incognito Browser -> 100% Data Utuh dari Database Cloud Tanpa Pernah Kembali ke Mockdata/Fallback)"
 },
 {
  "no": 88,
  "phase": "FASE 4: FITUR BARU & KEAMANAN (3 DES 2026: CATATAN QUICKDROP & AUDIT)",
  "category": "Share WhatsApp",
  "scenario": "Bagikan Album Galeri & Lightbox ke WhatsApp (Ponsel: Gambar Sampul Terlampir + Judul/Tanggal/Tautan Tanpa Deskripsi; Web: wa.me)"
 },
 {
  "no": 89,
  "phase": "FASE 4: FITUR BARU & KEAMANAN (3 DES 2026: CATATAN QUICKDROP & AUDIT)",
  "category": "Share WhatsApp",
  "scenario": "Bagikan Acara ke WhatsApp (Ponsel: Poster Agenda ber-QR Terlampir, Tanpa Deskripsi; Web: wa.me)"
 },
 {
  "no": 90,
  "phase": "FASE 4: FITUR BARU & KEAMANAN (3 DES 2026: CATATAN QUICKDROP & AUDIT)",
  "category": "Share WhatsApp",
  "scenario": "Bagikan Formulir ke WhatsApp dari Halaman Publik & Tab Formulir Portal (Ponsel: Poster QR Terlampir, Tanpa Deskripsi; Web: wa.me)"
 },
 {
  "no": 91,
  "phase": "FASE 4: FITUR BARU & KEAMANAN (3 DES 2026: CATATAN QUICKDROP & AUDIT)",
  "category": "Form Builder",
  "scenario": "Catatan per Isian (Admin Isi 'Catatan untuk pendaftar' -> Tersimpan di Database -> Tampil Kecil di Bawah Isian Formulir Publik, Terbaca Screen Reader; Isian Tanpa Catatan Tidak Menampilkan Apa-apa)"
 },
 {
  "no": 92,
  "phase": "FASE 4: FITUR BARU & KEAMANAN (3 DES 2026: CATATAN QUICKDROP & AUDIT)",
  "category": "Privasi (UU PDP)",
  "scenario": "Pemberitahuan Privasi (Halaman /#privasi, Tautan Footer, Kategori Aspirasi 'Permintaan Data Pribadi' Privat, Persetujuan Wajib di Formulir)"
 },
 {
  "no": 93,
  "phase": "FASE 4: FITUR BARU & KEAMANAN (3 DES 2026: CATATAN QUICKDROP & AUDIT)",
  "category": "Ketahanan",
  "scenario": "Database Kosong: Semua Halaman Publik Tetap Tampil dengan Keadaan Kosong yang Rapi (Tanpa undefined/NaN/Error, Tanpa Pesan Kosong Ganda)"
 },
 {
  "no": 94,
  "phase": "FASE 4: FITUR BARU & KEAMANAN (3 DES 2026: CATATAN QUICKDROP & AUDIT)",
  "category": "Keamanan",
  "scenario": "Header Keamanan & CSP Ketat (script-src 'self', HSTS, HTTP->HTTPS, Anti-Framing, Berkas Repo Tidak Terbuka, 0 Pelanggaran CSP di Semua Halaman)"
 }
];
