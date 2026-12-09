# CLAUDE.md — Portal Culture Network Team IT APD

Portal internal CNT, Group IT APD, Bank Mandiri. Repo **publik** `gahasapurba/cntitapd-web`, branch `master` auto-deploy ke Netlify (https://cntitapd.netlify.app). Supabase ref `xarcxbfgeoetyhpqsick` (Singapura, akun Supabase terpisah dari project lain pemilik).
Status, keputusan, dan riwayat insiden: **`docs/HANDOFF.md` (baca dulu)**.

## Aturan kerja
- Balas pemilik dalam Bahasa Indonesia. Nama resmi: **Culture Network Team**; nilai kudos = motto Bank Mandiri **Akrab, Kompak, Melesat** (`src/utils/coreValues.ts`; menggantikan 6 nilai AKHLAK sejak 9 Des 2026). Warna pita = biru/toska/kuning (`ValueBand`).
- `git pull` dulu. Sebelum push: `npm run build`, `npm test`, `npm run test:rls`. Untuk perubahan UI juga jalankan uji di `scripts/ui/` yang relevan (minimal `ui-smoke`, `ui-router`, `ui-axe` = 0 pelanggaran, `ui-admin` bila menyentuh portal, `ui-csp` bila menambah skrip/sumber luar atau mengubah `netlify.toml`) dan cek visual 4 matriks (web/ponsel × terang/gelap).
- **Setiap perubahan wajib diuji, jangan pernah dilewati (aturan pemilik 9 Des)**, di semua browser:
  - Chrome dan Safari (WebKit), web dan ponsel, tema terang dan gelap.
  - Platform diemulasikan di Mac ini:
    - Mac: Chrome + WebKit desktop.
    - Windows: Chromium desktop, mesin yang sama dengan Chrome/Edge; font Windows tidak tercakup.
    - iOS: WebKit mode iPhone.
    - Android: Chromium mode Android.
  - Jalankan `node scripts/ui/run-browsers.mjs <skrip…>` (`BROWSERS=chrome,webkit,android`, lihat `scripts/ui/browserLaunch.mjs`; viewport < 768 px = ponsel).
  - Safari asli di Mac lewat `safaridriver` bila pemilik sudah menjalankan `sudo safaridriver --enable`.
  - **Jangan memasang Xcode/Android Studio** (terlalu besar; keputusan pemilik).
  - Laporkan hasil per browser dan sebutkan apa yang tidak bisa diuji.
- Alat uji tidak ada di package.json, pasang sekaligus dalam satu perintah: `npm i --no-save puppeteer-core axe-core sharp playwright-core@1.65.2` (1.65.x cocok dengan WebKit 2388 di `~/Library/Caches/ms-playwright`); `CHROME_PATH` = Chrome for Testing dari Playwright di laptop ini.
- **Hemat egress Supabase (paket Free, kuota Cached Egress 5 GB/siklus, pernah 156% karena uji):** setiap skrip uji browser wajib memanggil `guardStorage(browser)` dari `scripts/ui/storageGuard.mjs` (foto storage diganti placeholder di browser). Jangan menjalankan run besar berulang-ulang tanpa perlu; `REAL_PHOTOS=1` hanya bila benar-benar butuh foto asli.
- **CSP ketat** (`netlify.toml`): `script-src 'self'` tanpa inline/eval. Jangan menambah `<script>` inline (pakai berkas di `public/`), dan sumber luar baru harus ditambahkan ke CSP. `vite preview` memakai header yang sama.
- Desain: warna hanya lewat token (`src/styles/tokens.css`, kelas mis. `text-ink`, `bg-subtle`, `text-navy-ink`); nilai warna **hex saja** (ekspor PDF/PNG memakai html2canvas). Komponen dari `src/ui/`.
- **Hemat deploy Netlify**: gabungkan perubahan dalam satu push; commit dokumen/uji saja pakai `[skip netlify]`, tetapi commit aplikasi harus jadi HEAD saat butuh deploy; setelah push pastikan hash `index-*.js` produksi sama dengan `dist/`.
- Commit per bagian; trailer `Co-Authored-By` sesuai instruksi sesi.

## Data produksi (wajib)
- **Data produksi tidak boleh dihapus.** Migrasi hanya aditif (`supabase/migrations/`), diuji di `supabase/tests/rls.test.mjs`. Perubahan RLS/skema/RPC di produksi butuh **OK pemilik**.
- **Push file ke `supabase/migrations/` = langsung diterapkan ke produksi** (integrasi GitHub Supabase, branch `master`; tercatat di `supabase_migrations.schema_migrations`). Uji dulu di `npm run test:rls` dan dry-run di produksi dalam `BEGIN … ROLLBACK` lewat Management API; migrasi harus idempoten. Setelah push, pastikan versinya tercatat di `schema_migrations` (dan check "Supabase Preview" muncul di commit HEAD); 9 Des integrasi tidak berjalan, lalu migrasi diterapkan lewat Management API dalam satu transaksi + `INSERT INTO supabase_migrations.schema_migrations (version, name, statements)`. Untuk menghapus kolom: hentikan pemakaian di kode + deploy dulu, baru push migrasinya.
- Cek backup: `npm run verify:backup` (unduh + dekripsi di memori + pulihkan ke PGlite). Kecocokan storage ↔ DB: `node scripts/reconcile-storage.cjs` (laporan; `--apply` menghapus berkas yatim > 24 jam dengan login admin).
- Sebelum menulis ke produksi: `gh workflow run daily-backup.yml`, pastikan artefak `-database` bisa didekripsi (unduh ke scratchpad, hapus segera; **jangan simpan backup di laptop**).
- Uji UI yang menulis: hanya buat baris bertanda `UJI OTOMATIS <waktu>`, hapus hanya baris itu (`node e2e/cleanup.mjs --apply`), bandingkan jumlah baris sebelum/sesudah. **Jangan pernah memakai URL file storage produksi sebagai data uji** (pernah menghapus foto asli).
- Jangan cetak data peserta (nama, NIP, email, WA) di log atau laporan.
- Runner master checklist: `e2e/` (lihat `e2e/README.md`), hasil ke Google Sheet "CNT IT APD · Hasil Uji Master Checklist (Fase 5)".

## Rahasia
- Hanya di `.env` (di-ignore Git), secret GitHub, dan catatan pribadi pemilik di luar repo. **Jangan pernah mencetak nilai rahasia**, termasuk dalam bentuk "disamarkan"; baca nama kunci saja atau pakai skrip yang tidak mencetak nilai.
- Kunci di `.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_MGMT_TOKEN` (SQL via Management API), `BACKUP_PASSPHRASE`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`.
- Jangan mengambil service-role key lewat Management API untuk membuat sesi admin (ditolak pemilik).

## Privasi (UU PDP)
- Halaman `/#privasi` (`src/components/privacy/PrivacyPage.tsx`). Bila cara pemrosesan data berubah (data baru, penyimpanan baru, pihak baru), perbarui halaman itu dan `PRIVACY_EFFECTIVE_DATE`.
- Formulir pendaftaran wajib centang persetujuan; waktunya di `submissions.data._privacyConsentAt`. Kunci berawalan `_` bukan isian formulir.
- Permintaan data pribadi masuk lewat Aspirasi kategori `Permintaan Data Pribadi` (privat, dijaga juga di server oleh migrasi `20261203050000`). Tanggapi ≤ 3 × 24 jam.

## Peta kode singkat
- `src/App.jsx` memuat data (TanStack Query, `src/lib/queries.ts`) dan handler; navigasi tab di `src/lib/appNavigation.tsx` (`/#tab`, deep link `/?event=`, `/?form=`, `/?gallery=`, `/?stats=`, `/admin`).
- Halaman publik di `src/components/<fitur>/`; portal admin di `src/admin/` (`tabs/`, `modals/`), konteks `AdminPortalContext`.
- Social Wellbeing Generator (tab admin `wellbeing`): `src/admin/wellbeing/` (teks murni + render canvas) dan aset statis `public/wellbeing/` (latar WebP + font berlisensi OFL, `fonts/LICENSES.txt`); semua diproses di browser, tanpa tabel/storage; hanya pembuatan kartu yang dicatat di Log aktivitas lewat RPC `log_wellbeing_card` (jenis, diunduh/dibagikan, dan isian teks kartu; foto tidak dikirim).
- Disamakan dengan Bapekkris (8 Des): PWA (`vite-plugin-pwa`, `vite.config.js`; service worker tidak didaftarkan di browser otomatis dan hanya menyimpan respons pengunjung anonim), SEO per halaman `src/lib/seo.ts` + edge function `og-preview` (hanya `/`) & `sitemap`, statistik pengunjung `src/lib/analytics.ts` (RPC `track_page_view`), font lokal `public/fonts/`, `utils/dateUtils.ts` aman zona waktu (WIB), `components/events/calendarExport.ts`.
- Kiriman publik lewat RPC (`submit_form`, `submit_rsvp`, `submit_kudos`, `submit_aspirasi`, `submit_pulse`) yang didefinisikan di migrasi; pesan error RPC dipetakan di `src/lib/supabase.ts`.
