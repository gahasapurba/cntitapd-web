# Uji UI lokal (puppeteer-core + Chrome sistem)

Menjalankan Vite di port 5179 (terhubung ke Supabase produksi lewat `.env`), membuka Chrome headless, lalu mematikan keduanya. **Tidak menulis data** (pengunjung biasa; login salah saja).


**Hemat egress Supabase (Des 2026):** semua skrip memasang `storageGuard.mjs`. Setiap GET berkas storage publik (foto, thumbnail, aset) dijawab di browser dengan JPEG abu-abu 267 byte, jadi tidak ada foto produksi yang diunduh. Dulu run uji berulang mendorong Cached Egress paket Free ke 156% (7,8/5 GB). Jalankan dengan `REAL_PHOTOS=1` hanya bila sebuah uji benar-benar butuh foto asli (memakai kuota). Skrip baru wajib memanggil `guardStorage(browser)` setelah `puppeteer.launch`.

```bash
npm i --no-save puppeteer-core axe-core     # sekali per laptop
node scripts/ui/ui-smoke.mjs       # 15 cek pengunjung
node scripts/ui/ui-router.mjs      # 20 cek navigasi/URL
node scripts/ui/ui-form-open.mjs [folder]   # formulir TERBUKA (catatan per isian disuntik di memori, tenggat diundur di memori browser, semua request tulis diblokir, tombol kirim terakhir tidak pernah ditekan)
node scripts/ui/ui-organization.mjs [folder] # 15 cek Organisasi (bagan, profil, cari/filter, ekspor PDF benar-benar terunduh, ponsel); hanya baca
node scripts/ui/ui-gallery.mjs [folder]      # 16 cek Galeri (penampil, thumbnail, lightbox keyboard/fokus, pilih album + URL, deep link, album tak ada, sampul lazy di ponsel); hanya baca
node scripts/ui/ui-kudos-aspirasi.mjs [folder] # 24 cek Kudos & Aspirasi (validasi, pemilih nilai, filter batang, unduh kartu PNG, tile status, Beranda→Aspirasi, ponsel); like tidak diklik, konfirmasi tidak disetujui
node scripts/ui/ui-assets.mjs                # 10 cek Aset (evolusi logo, tautan unduh + berkas lewat /storage-proxy benar-benar terambil, cari, ponsel); hanya baca
node scripts/ui/ui-stats.mjs [folder]        # 24 cek Statistik & undian dengan SESI ADMIN TIRUAN (adminSession.mjs): hero, grafik terurut, sort/cari/halaman tabel, undian sungguhan — simpan gagal (diblokir: peringatan + coba lagi) dan simpan sukses (dijawab lokal lewat fakeWrites), ponsel
node scripts/ui/ui-upload.mjs                # 8 cek unggah foto: galeri dikompres + thumbnail (__t), foto profil diperkecil; storage & tabel dijawab lokal (fakeWrites)
node scripts/ui/ui-share-wa.mjs             # 30 cek tombol WhatsApp galeri/acara/formulir: ponsel = share sheet dengan 1 gambar + judul & tautan tanpa deskripsi, web = wa.me (share & window.open dipalsukan, tidak ada yang terkirim)
node scripts/ui/ui-csp.mjs [--no-build]     # 37 cek CSP pada BUILD PRODUKSI dengan header asli netlify.toml (vite preview): semua halaman, admin, statistik, sertifikat + ekspor PDF/PNG, poster QR, .ics, lightbox, CSV; 0 pelanggaran
node scripts/ui/ui-empty-db.mjs              # situs dengan DATABASE KOSONG (semua bacaan dijawab kosong, tulis dibatalkan), halaman publik + tab admin, 4 matriks
node scripts/ui/look-stats.mjs <folder> [light|dark] [lebar]   # screenshot statistik + undian (sesi admin tiruan)
node scripts/ui/ui-parity.mjs [--no-build]   # 40 cek fitur yang disamakan dengan Bapekkris (build produksi + CSP asli): Statistik pengunjung (RPC dijawab lokal), log aktivitas rentang waktu + rincian sebelum/sesudah, urutan FAQ (simpan dijawab lokal), Ekspor CSV pengurus, ringkasan terlipat di ponsel, judul/meta/canonical per halaman, noindex admin, manifest PWA + ikon, robots.txt, font lokal (tanpa Google Fonts), pemberitahuan offline, tidak ada hitungan kunjungan dari browser otomatis, 4 matriks
SHOT_DIR=/tmp/x node scripts/ui/look-parity.mjs   # 60 cek visual 4 matriks (web/ponsel × terang/gelap) untuk layar 8 Des + Social Wellbeing: tanpa scroll horizontal, tanpa galat CSP/halaman, axe 0, rincian log tabel (lebar) / daftar bertumpuk (ponsel) tanpa kata terpotong, font & logo lokal, tombol kalender, pemberitahuan offline; simpan tangkapan layar untuk dicek mata
node scripts/ui/ui-wellbeing.mjs [--no-build] # 33 cek Social Wellbeing Generator pada build produksi + CSP asli: 4 jenis kartu, validasi, dropdown departemen, unggah foto (berkas uji sintetis) + perbesar/geser, unduh PNG 1588×1119 + nama berkas, templat bayi biru/merah muda, GH/DH; tidak ada tulis ke Supabase; 4 matriks (SHOT_DIR=folder untuk screenshot)
node scripts/ui/ui-admin.mjs                 # 94 cek Admin portal (sesi admin tiruan): kerangka, konten (B), organisasi (C), acara & galeri (D), formulir & data pendaftaran (E), dialog edit/hapus/LPJ/kelola admin (F): label, validasi tanpa tulis, opsi bersyarat, filter, mode cetak
node scripts/ui/ui-axe.mjs [--only public|admin] [--verbose]   # 108 audit axe WCAG 2.2 A/AA: halaman publik, tab & dialog admin, statistik; terang/gelap, desktop/ponsel
node scripts/ui/look-admin.mjs <folder> <light|dark> <lebar> [awalan-label-tab ... | all | dialogs]   # screenshot Admin portal (dialogs = semua dialog, atas & bawah)
node scripts/ui/look.mjs <folder> "nama|/#event|light|1440" "nama-hp|/#event|dark|390"   # screenshot
node scripts/ui/look-events.mjs <folder>   # screenshot + uji dialog halaman Acara
```

Chrome di lokasi lain: `CHROME_PATH=/path/ke/chrome node scripts/ui/...` (laptop rumah tanpa Chrome: Chromium Playwright di `~/Library/Caches/ms-playwright/chromium-*/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`).
Skrip menjalankan Vite di grup proses sendiri dan mematikannya di akhir (Zero Background Task).
Aturan uji yang menulis ke produksi: lihat `docs/HANDOFF.md` (insiden 27 Nov).

Catatan: bila banyak uji gagal bersamaan dengan data kosong (bagan tanpa orang, galeri tanpa album), cek Supabase dulu lalu jalankan ulang; pernah terjadi gangguan sesaat saat memuat data (2 Des 2026).

## Sesi admin tiruan (`adminSession.mjs`)
Untuk halaman khusus admin tanpa login sungguhan dan tanpa data pribadi asli: sesi Supabase palsu di localStorage, `admin_profiles` dijawab super_admin, tabel pribadi (submissions, event_rsvps, lucky_draws, aspirasi, kudos_likes) dijawab **data sintetis** dari formulir publik ("Peserta Uji 01"…), tabel publik diambil asli dengan anon key, semua penulisan dibatalkan & dicatat.
