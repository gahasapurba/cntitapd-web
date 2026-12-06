# Catatan Serah-Terima Pengembangan — CNT IT APD Web

Dokumen ini merangkum status perombakan website **Culture Network Team (CNT) Group IT Application Delivery, Bank Mandiri** agar pekerjaan bisa dilanjutkan dari perangkat lain (atau sesi AI baru) tanpa kehilangan konteks. **Tidak berisi rahasia** — kredensial disimpan terpisah di luar repo (QuickDrop).

Terakhir diperbarui: 2 Desember 2026 (Fase 0, 1 & 2 selesai; Fase 3 — redesign — sedang berjalan, 9 dari 11 bagian selesai, lihat 6c).

---

## 1. Cara melanjutkan di perangkat lain

1. `git pull origin master` (wajib, sesuai [standar kerja](../.agent/rules/standar-kerja.md)).
2. Pastikan `.env` ada di root repo (tidak ikut Git) dengan empat variabel:
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_MGMT_TOKEN`, `BACKUP_PASSPHRASE`.
3. `npm install` lalu `npm run build`.
4. Untuk AI (Claude Code): baca dokumen ini dan `.agent/rules/standar-kerja.md`, lalu lanjutkan dari bagian **6c. Status Fase 3** (halaman berikutnya: Formulir). Status Fase 1 & 2 di 6a–6b.
5. Uji aturan akses database secara lokal (tanpa menyentuh produksi): `npm run test:rls` (50 uji, Postgres WASM/PGlite).
6. Uji UI lokal: `npm i --no-save puppeteer-core axe-core`, lalu `node scripts/ui/ui-smoke.mjs` dan `node scripts/ui/ui-router.mjs` (lihat `scripts/ui/README.md`).

---

## 2. Tentang project

- Portal internal tim budaya **Culture Network Team** (nama resmi; bukan "Culture & Change Agent Network" seperti di README lama) Group IT APD, Direktorat IT Bank Mandiri. Audiens: pegawai IT APD, mayoritas membuka dari **laptop kantor**.
- Periode aktif 2027; 4 divisi: Experience & Activity, Collective Wellbeing, Creative Media, Talent & Interest.
- Fitur: profil & organigram lintas periode, acara + RSVP + formulir (Townhall), open recruitment (mengumpulkan NIP, email, WhatsApp, CV), galeri, Kudos & Aspirasi, kit aset logo, Admin Portal (statistik pendaftar, lucky draw, poster QR).
- Stack: React 19 + Vite 6 (JSX, tanpa TypeScript), Supabase (DB + storage `cnt-media`), Netlify (auto-deploy dari `master`, edge function `og-preview`).
- Produksi: https://cntitapd.netlify.app — Supabase project `xarcxbfgeoetyhpqsick` — repo publik `gahasapurba/cntitapd-web`.

---

## 3. Keputusan yang sudah disepakati (27 Nov 2026)

| Topik | Keputusan |
|---|---|
| Alur | Sama seperti bapekkris-web: Fase 0 darurat → 1 keamanan & integritas data → 2 arsitektur → 3 redesign → 4 fitur → 5 uji Master Checklist → 6 rilis publik |
| Data | **Data produksi tidak boleh dihapus.** Migration hanya aditif; bandingkan jumlah baris sebelum/sesudah dengan baseline (bagian 5) |
| Nama | **Culture Network Team** |
| Kudos | Wajib **6 nilai AKHLAK**: Amanah, Kompeten, Harmonis, Loyal, Adaptif, Kolaboratif (set sekarang — Kolaboratif, Inovatif, Harmonis, Integritas, Dedikasi — salah) |
| Repo | Tetap **publik**; backup artifact dienkripsi |
| Target rilis | Tidak ada tenggat |
| Akses DB | Pemilik mengizinkan SQL lewat Management API; perubahan RLS/skema di produksi tetap minta OK dulu |
| Cara kerja AI | Proses lama (unduhan, CI, tes) diberi batas waktu pendek, dicek berkala, dan selalu dilaporkan — jangan menunggu diam-diam. Balas dalam Bahasa Indonesia, laporan 5 bagian sesuai standar kerja |

---

## 4. Fase 0 — Darurat ✅ SELESAI (27 Nov 2026)

- Backup GitHub Actions **dienkripsi** (AES-256 + PBKDF2, `openssl`): artifact repo publik bisa diunduh akun GitHub mana pun, dan backup berisi data pendaftar. Secret `BACKUP_PASSPHRASE` (salinan di `.env` dan QuickDrop). Tanpa secret workflow sengaja gagal.
- Dua artifact per backup: `…-database` (±90 KB) dan `…-full` (database + storage, ±122 MB; salinan ganda `*_latest` tidak lagi diunggah).
- Membuka: `export BACKUP_PASSPHRASE=…` lalu
  `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -pass env:BACKUP_PASSPHRASE -in <nama>-database.json.enc -out backups/backup_latest.json`
  (arsip lengkap: `-in <nama>-full.zip.enc -out backups/supabase_full_backup_latest.zip`). Nama keluaran itu yang dibaca skrip restore.
- Diverifikasi: backup terenkripsi dibuka ulang → 94 baris, identik dengan baseline. 13 artifact lama (tanpa enkripsi) dihapus.
- Log backup tidak lagi mencetak nama berkas storage.
- 9 nomor WhatsApp pengurus di `supabase_seed.sql` → `NULL` (nilai asli tetap di DB produksi & backup). Riwayat Git lama sengaja tidak ditulis ulang.
- Hal yang sama diterapkan ke bapekkris-web.

---

## 5. Baseline produksi (27 Nov 2026, sebelum Fase 1)

| Tabel | Baris | Tabel | Baris |
|---|---|---|---|
| tenures | 1 | forms | 2 |
| tenure_roles | 6 | submissions | **16** |
| departments | 13 | lucky_draws | 0 |
| divisions | 4 | event_rsvps | 0 |
| members | 30 | faqs | 5 |
| events | 1 | brand_assets | 2 |
| galleries | 9 | page_settings | 3 |
| kudos | 1 | aspirasi | 1 |

Total **94 baris**. Storage `cnt-media`: 39 berkas, 123 MB. DB 13 MB. `auth.users`: 0. Fungsi di schema public: tidak ada.

Policy aktif: semua tabel `FOR ALL` untuk `public` ("Public full access …"), ditambah policy duplikat lama di `lucky_draws`, `tenure_roles`, `departments`; storage `Public Access cnt-media` `FOR ALL` untuk anon.

---

## 6a. Status Fase 1 (27 Nov 2026)

**Diterapkan di produksi** (migration `20261127000000_secure_access_and_admin_roles.sql`, OK pemilik):
- Backup manual sebelum migration diverifikasi (94 baris). Sesudah migration: **94 baris, identik per tabel** dengan baseline; storage 39 berkas; 0 policy lama tersisa; 34 policy & 20 fungsi identik dengan `supabase_schema.sql`.
- Uji REST produksi sebagai anon: data pribadi, tabel aspirasi, admin_profiles & semua penulisan ditolak; RPC publik berjalan (tenggat Townhall terbaca WIB, kategori kudos lama ditolak, like/batal like bersih); upload anon ke `gallery/` & `.exe` ditolak.
- Kode klien (commit `118dca7`): penulisan per baris, Supabase Auth + peran, RPC publik, tanpa cache data pribadi, 17 probe kolom dihapus, validasi input & berkas ≤ 20 MB, bug kartu "Sedang Dibuka", event terdekat, tahun footer, nama Culture Network Team.
- Uji UI localhost (headless Chrome, 15 cek pengunjung) lulus: tanpa request gagal, tanpa request tabel pribadi, localStorage bersih.
- Kudos: data lama hanya 1 baris berkategori "Harmonis" (sudah AKHLAK) → **tidak perlu pemetaan**.
- `forms.deadline` di produksi bertipe TIMESTAMPTZ berisi digit jam WIB berlabel UTC; `form_deadline_wib()` menafsirkannya. `supabase_schema.sql` kini identik dengan kolom produksi.
- Backup kini juga menyimpan `admin_profiles` & `kudos_likes` (backup 07:36 UTC diverifikasi, 94 baris).

**Sisa langkah Fase 1:**
1. ~~Akun super admin pertama~~ — selesai 27 Nov: akun email pemilik disalin dari project Bapekkris (`zkvjudumhhnwxchhakjl`) atas permintaan pemilik, **password sama dengan Bapekkris**, lalu ditetapkan `super_admin`. Catatan: kedua project kini terpisah — mengganti password di satu project tidak mengubah yang lain.
2. Uji produksi sebagai super admin & admin divisi (login UI, simpan/hapus data uji, Kelola Admin). Uji REST dengan akun uji sementara via service_role ditolak oleh izin otomatis Claude Code di laptop kantor — minta izin pemilik atau uji lewat akun nyata.
3. ~~Hapus drop Quick Drop "LANGKAH LANJUT DI LAPTOP KANTOR"~~ — sudah dihapus 27 Nov (drop passphrase tetap).

## 6. Fase 1 — Keamanan & integritas data (rencana awal, untuk referensi)

### Temuan yang harus ditutup
| # | Masalah | Lokasi |
|---|---|---|
| K1 | RLS `FOR ALL USING (true)` di 16 tabel — anon bisa baca/ubah/hapus semua | `supabase_schema.sql` |
| K2 | Browser setiap pengunjung mengunduh seluruh `submissions` (NIP, email, WA, CV) | `fetchAllCloudState` di `src/lib/supabase.js` |
| K4 | Login admin hanya di klien, hash SHA-256 tanpa salt di repo publik | `src/components/AdminPortal.jsx:94-104, 769-800` |
| K5 | Storage `cnt-media` `FOR ALL` untuk anon | skema |
| K6 | `pushCloudState` menulis seluruh list lalu menghapus ID yang tidak ada → admin dengan list basi menghapus data baru orang lain; `lucky_draws` `delete not in` | `src/lib/supabase.js:1330-1480`, dipanggil 76× di `src/App.jsx` |
| K8 | Semua data (termasuk pendaftar) di-cache di `localStorage` | `saveLocalCache` |

### Rencana (acuan: bapekkris-web `supabase/migrations/20261125000000_secure_access_and_admin_roles.sql`, template asalnya sama)
1. Backup manual dulu (`gh workflow run daily-backup.yml`), verifikasi artifact `-database` bisa dibuka.
2. Migration `supabase/migrations/<ts>_secure_access_and_admin_roles.sql` (idempotent, aditif):
   - `admin_profiles` + peran `super_admin` / `division_admin`; helper `is_admin`, `is_super_admin`, `can_manage_division`, `can_manage_event`, `can_manage_form`.
   - Hapus semua policy "Public full access" & duplikat lama; RLS per tabel: konten publik dibaca semua orang, ditulis admin; acara draft (`is_public=false`) tersembunyi dari anon; FAQ belum terbit tersembunyi.
   - `submissions`, `event_rsvps`, `lucky_draws`, `aspirasi` (isi non-publik) hanya untuk admin berwenang.
   - RPC publik SECURITY DEFINER: `get_registration_counts`, `get_event_attendees`, `is_submission_value_taken`, `track_submissions`, `get_accepted_submissions`, `submit_form` (kuota, tenggat WIB lewat `parse_wib_deadline`, field unik — atomik), `submit_rsvp`, **khusus CNT**: `submit_kudos`, `like_kudos` (satu like per perangkat, tidak lewat upsert baris), `submit_aspirasi`, `get_public_aspirasi`. Admin: `assign_admin_role`, `revoke_admin_role`.
   - Storage: anon hanya INSERT ke folder unggahan formulir dengan batas tipe/ukuran; update/hapus hanya admin.
   - Unique index pemenang undian per acara.
3. Kode:
   - Login lewat Supabase Auth, hapus `sha256` & hash; tab "Kelola Admin" (super admin).
   - Ganti `pushCloudState` dengan penulisan per baris (`saveRow`/`deleteRow`, cek error); form publik, RSVP, kudos, aspirasi lewat RPC.
   - Tabel pribadi hanya di-fetch saat admin login; buang cache data pribadi di localStorage.
   - Buang 17 probe `check*Column()` (menghasilkan 7 error 400 setiap halaman dimuat) setelah kolom live dipastikan.
   - Validasi input publik (panjang, email, tipe & ukuran file ≤ 20 MB).
4. Bug yang ikut diperbaiki di Fase 1:
   - Kartu formulir yang lewat tenggat tetap berlabel "✓ Sedang Dibuka" (bersebelahan dengan badge "DITUTUP").
   - Beranda "Event & Kegiatan Terdekat" menampilkan acara yang sudah selesai.
   - Kategori Kudos → 6 nilai AKHLAK; data lama dipetakan, tidak dihapus (Inovatif→Adaptif, Integritas→Amanah, Dedikasi→Loyal — konfirmasi pemetaan ke pemilik dulu).
   - Footer "© 2027" mengikuti tahun periode, seharusnya tahun berjalan.
   - Nama "Culture Network Team" diseragamkan (README, meta, footer).
5. Pemilik membuat akun admin pertama (Supabase → Authentication → Users), lalu AI menetapkannya `super_admin`.
6. Minta OK pemilik → terapkan migration ke produksi → bandingkan jumlah baris dengan baseline → uji RLS lewat REST sebagai anon / super admin / admin divisi (akun uji sementara, hapus setelahnya) → uji UI Playwright → perbarui `supabase_schema.sql` & seed → push.

---

## 6b. Status Fase 2 — Arsitektur ✅ SELESAI (27 Nov 2026)

- **TypeScript** (`tsconfig` strict + allowJs, `npm run typecheck`, build menjalankan `tsc`). Tipe tabel di `src/types/database.ts`; regenerate setiap ada perubahan skema:
  `curl -s "https://api.supabase.com/v1/projects/xarcxbfgeoetyhpqsick/types/typescript" -H "Authorization: Bearer $TOKEN" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).types))' > src/types/database.ts`
  `src/lib/supabase.ts` & seluruh `src/utils/*` sudah `.ts` (output esbuild identik dengan JS lama).
- **React Router** (`src/lib/appNavigation.tsx`): Back/Forward berfungsi, format link lama tetap (`/?event=`, `/?form=`, `/?gallery=`, `/?stats=`, `/admin`; `?galeri=` lama ikut didukung).
- **TanStack Query** (`src/lib/queries.ts`): satu query per tabel, realtime hanya memuat ulang tabel yang berubah; polling 60 dtk (berhenti saat tab tersembunyi), staleTime 30 dtk. Muat awal 14 request (dulu: semua tabel setiap 60 dtk + setiap perubahan). Aspirasi: super admin dari tabel, lainnya lewat RPC publik.
- **Pecah komponen**: `AdminPortal.jsx` 16.210 → ±2.250 baris (`src/admin/tabs/*`, `modals/*`, `modals/edit/*Fields.tsx`, state dibagikan lewat `AdminPortalContext`); `EventRegistrationStats` → `registration-stats/` (hook + 11 section); `DynamicFormSection` → `dynamic-form/` (hook + 8 section). Hook masih `.jsx`; section `.tsx` dengan nilai context `any` — ditipekan saat redesign Fase 3.
- **zod + react-hook-form**: `src/admin/validation/schemas.ts`; `AdminLoginForm.tsx`, `AdminAccountsPanel.tsx`.
- **Vitest** (`npm test`, 24 uji: kesetaraan skema vs kode lama ±39.000 input + skema URL). `npm run test:rls` tetap terpisah.
- Verifikasi tiap langkah: tampilan teks 14 tab admin + 11 dialog edit, halaman formulir & statistik, pesan validasi — identik dengan versi sebelumnya (sesi admin tiruan khusus browser uji, semua penulisan diblokir).
- Bug lama yang ikut ditemukan & diperbaiki: pemilih field diagram statistik memanggil `setOptionFilter` yang tidak pernah ada (ReferenceError); dua hook sempat kehilangan import konstanta saat dipindah (tertangkap pemindai sebelum commit).
- Uji dengan login super admin sungguhan (localhost → Supabase produksi, 27 Nov): login, 16 pendaftar terlihat, Kelola Admin, aspirasi, statistik acara, tambah+hapus FAQ uji, logout — lulus. Bug lama ikut diperbaiki: form tambah FAQ mewajibkan kategori tanpa kolom kategori (FAQ tak pernah bisa disimpan).
- **Insiden 27 Nov:** skrip uji awal mengklik tombol "Hapus" yang salah dan menghapus `faq-1`; dipulihkan persis dari backup terenkripsi 07:57 UTC dalam beberapa menit (isi seluruh tabel diverifikasi identik dengan backup). Aturan uji sejak itu: backup dulu, hapus hanya baris uji bertanda "UJI OTOMATIS …", konfirmasi hanya bila dialog menyebut baris uji itu, bandingkan jumlah baris sebelum/sesudah.
- Catatan: CNT belum punya perbaikan zona waktu WIB untuk tenggat/“hari ini” di browser (bapekkris `f745aca`); layak dibawa di Fase 3/4.

## 6c. Status Fase 3 — Redesign 🔄 SEDANG BERJALAN (27 Nov 2026)

**Konsep disetujui pemilik: "B (Dashboard Modern) + aksen C"** — mockup di `docs/design/fase3/` (PNG web/mobile terang/gelap + `mockup-D-Gabungan.html`). Konsep A (editorial) ditolak karena terlalu mirip Bapekkris.
- Font Plus Jakarta Sans; latar abu-biru dingin (`#f3f5f9`), kartu putih; hero navy + stat tile; aksen emas (kartu kudos kuning); pita 6 warna AKHLAK di header/footer; judul besar tebal; kartu divisi bernomor 01–04 berwarna AKHLAK.
- Rilis **langsung ke master per halaman**; tiap halaman: build + typecheck + vitest + `scripts/ui/ui-smoke.mjs` + `ui-router.mjs` + screenshot terang/gelap/ponsel, commit, push, laporan 5 bagian.

**Fondasi (selesai):**
- Tailwind v4 (`@tailwindcss/vite`, tanpa preflight), cascade layer `@layer theme, legacy, utilities`. Token di `src/styles/tokens.css` (terang/gelap, tint/ink AKHLAK, hero); CSS lama di `src/styles/legacy.css`; pemetaan kelas di `src/index.css` (`@theme inline`: page, surface, subtle, line, ink, muted, dim, navy, hero*, gold*, field*, pill*, amanah…kolaboratif + `-tint`/`-ink`).
- Warna hanya hex (tanpa oklch/color-mix) — ekspor PDF organigram memakai html2canvas.
- Tema mengikuti OS sampai pengunjung memilih (`src/lib/theme.ts`, kunci `cnt_theme_choice`; skrip pre-paint di `index.html`).
- Kit UI `src/ui/`: Button/ButtonLink, Card/Eyebrow, Chip (+akhlakTone), AkhlakBand, Container/SectionHeader, Skeleton, EmptyState, **Dialog** (portal, focus trap bertumpuk, Esc, fokus kembali, bottom sheet di ponsel).
- `SiteHeader.tsx` / `SiteFooter.tsx` (ganti Navbar/Footer/Starfield). `FULL_BLEED_TABS` di `App.jsx` = tab yang sudah memakai `Container` sendiri.

**Halaman:**
| # | Halaman | Status |
|---|---|---|
| 1 | Beranda (`components/home/HomePage.tsx`) | ✅ |
| 2 | FAQ halaman sendiri (`components/faq/FaqPage.tsx`) | ✅ |
| 3 | Acara (`components/events/EventsPage.tsx` + hook `useProgram.jsx`) — commit `62b0f3e` | ✅ (kalender `EventCalendarView` masih gaya lama, label "COMPLETED" masih Inggris) |
| 4 | Formulir (`dynamic-form/FormsPage.tsx` + sections) — 28 Nov, laptop rumah | ✅ |
| 5 | Organisasi (`components/organization/`) — 28 Nov | ✅ |
| 6 | Galeri (`components/gallery/`) — 28 Nov | ✅ |
| 7 | Kudos & Aspirasi — dua halaman (`components/kudos/`, `components/aspirasi/`) — 2 Des | ✅ |
| 8 | Aset (`components/assets/`) — 2 Des | ✅ |
| 9 | Statistik pendaftaran / lucky draw (`registration-stats/EventStatsPage.tsx`) — 2 Des | ✅ |
| 10 | **Admin portal bergaya dashboard** — bertahap: A kerangka ✅ (2 Des) · B tab konten (FAQ, Aset, Visibilitas, Kudos & Aspirasi) ✅ (2 Des) · C organisasi (Periode, Divisi, Role, Departemen, Pengurus) ✅ (2 Des) · D acara (Acara, Galeri) ✅ (2 Des) · E formulir (Formulir, Data pendaftaran) ✅ (2 Des) · F dialog (edit, hapus, LPJ, kelola admin) ✅ (3 Des) | ✅ |
| 11 | Audit aksesibilitas axe WCAG AA = 0 pelanggaran — `ui-axe.mjs` 108/108 (3 Des) | ✅ |

**Catatan Formulir (28 Nov):** `DynamicFormSection.jsx` dihapus → `FormsPage.tsx` (dua kolom di desktop: formulir + pelacak di kolom utama, daftar formulir di kolom samping yang menempel; di ponsel daftar lebih dulu). Formulir yang ditutup (lewat tenggat / kuota penuh) kini menampilkan pemberitahuan, bukan kolom isian yang tak bisa dikirim. Label tertaut ke setiap kolom, `aria-invalid` + pesan error terhubung, radio dalam `fieldset`, input berkas bisa difokus keyboard, dialog konfirmasi & poster memakai `Dialog` (fokus awal tidak di tombol kirim). Status "Ditolak" ditampilkan sebagai "Belum lolos", "Direview" sebagai "Sedang ditinjau" (nilai di DB tidak berubah). Helper tampilan lama (`inputStyle`, `getStatusBadgeStyle`, `renderPostSubmissionNotes`) dihapus dari hook; `Segmented` pindah ke `src/ui`. Aturan CSS lama yang memaksa ukuran semua `h1`/`h2` di ponsel (`!important` mengalahkan utility) kini hanya berlaku di `.container` (halaman lama). Uji baru `scripts/ui/ui-form-open.mjs` (14 cek, tanpa menulis ke produksi).

**Catatan Organisasi (28 Nov):** `OrganizationSection.jsx` + `CrewMemberCard.jsx` dihapus → `organization/` (`useOrganization.jsx` logika lama apa adanya, `OrgChart.tsx`, `MemberCard.tsx`, `MemberDialog.tsx`, `OrganizationPage.tsx`). Bagan: garis penghubung netral hanya di desktop (ponsel = daftar bertumpuk), divisi 01–04 memakai aksen AKHLAK yang sama dengan Beranda (`src/ui/accents.ts`, satu sumber), baris anggota ringkas (label "Anggota Divisi …" yang berulang disembunyikan, nama tidak dipotong, WA jadi ikon). Saat mencari/filter, bagan disembunyikan (tetap di DOM untuk PDF). Foto digambar sebagai background-image agar crop di PDF sama dengan di layar (html2canvas mengabaikan object-fit). Ekspor PDF: warna latar dari token tema aktif, orientasi A4 mengikuti bentuk bagan (portrait untuk bagan tinggi). Semua aturan CSS `org-*`/`crew-member-card` lama dihapus dari `legacy.css`. Uji `scripts/ui/ui-organization.mjs` (15 cek).

**Catatan Galeri (28 Nov):** `GallerySection.jsx` dihapus → `gallery/` (`useGallery.jsx` logika lama apa adanya, `GalleryPage.tsx`, `Lightbox.tsx`). Penampil: foto + thumbnail (tombol, `aria-current`) di kiri, info album/aksi/tautan dokumentasi di kanan (desktop); geser kiri/kanan di ponsel. Kartu album kini berfoto sampul (lazy), jumlah foto, tanda "Sedang dilihat"; memilih album menggulir ke penampil. Lightbox: portal, fokus ke tombol tutup & terkunci, Esc/panah (dari hook), fokus kembali ke pembuka, kunci scroll. Aksi tidak lagi menumpuk di atas foto. Aturan `.gallery-window` lama dihapus. Uji `scripts/ui/ui-gallery.mjs` (16 cek).

**Catatan Kudos & Aspirasi (2 Des):** `KudosSection.jsx` dihapus → `kudos/` (`useKudos.jsx`, `KudosPage.tsx`) dan `aspirasi/` (`useAspirasi.jsx`, `AspirasiPage.tsx`); tab baru `aspirasi` di `PUBLIC_PAGE_IDS`, menu header "Kudos" & "Aspirasi". Visibilitas halaman kini satu fungsi `isPageVisible()` di `lib/appNavigation.tsx` (dipakai App, header, Beranda, tab Visibilitas Admin); kunci `aspirasi` yang belum diatur **mengikuti `kudos`** (diuji di `appNavigation.test.ts`). Pencarian cepat & tombol Beranda "Sampaikan ide" membuka Aspirasi. Kudos: juara budaya + grafik sebaran 6 nilai AKHLAK yang bisa diklik sebagai filter, pemilih nilai berupa chip, dinding 6 per halaman, error like tanpa `alert()`. Kartu PNG digambar ulang (navy, emas, pita AKHLAK; warna = token `--akhlak-*`); bug lama diperbaiki: di desktop Chrome/Edge kartu memicu share sheet (bisa macet) — kini Web Share hanya di ponsel, desktop langsung unduh. Aspirasi: tile jumlah per status (filter), papan tindak lanjut dengan tanggapan pengurus. Kit UI baru: `Notice`, `fieldClass`, `Pagination` (dipakai Formulir, Galeri, Kudos, Aspirasi). Uji `scripts/ui/ui-kudos-aspirasi.mjs` (24 cek).

**Catatan Aset (2 Des):** `AssetKitSection.jsx` dihapus → `assets/` (`assetUtils.ts` + uji unit, `AssetsPage.tsx`). Animasi morph logo yang berganti otomatis tiap 3,2 dtk (tanpa menghormati reduced-motion) diganti perbandingan berdampingan logo lama → logo sekarang. Aset tanpa tautan: tombol nonaktif "Berkas belum tersedia" (dulu `alert()`); katalog kosong kini punya keadaan kosong. Pratinjau tetap berlatar putih (logo navy terbaca di mode gelap), kecuali aset "white"/"dark". Uji `scripts/ui/ui-assets.mjs` (10 cek, termasuk berkas lewat `/storage-proxy` benar-benar terunduh).

**Catatan Statistik & undian (2 Des):** `EventRegistrationStats.jsx` → `registration-stats/EventStatsPage.tsx`; KPI digabung ke hero navy (`EventSummaryCard`: peserta/kuota + progress, status formulir terhubung), `RegistrationKpis` dihapus. "Diagram distribusi" (12 warna, batang tak terbaca) kini grafik batang satu warna `--akhlak-amanah` terurut terbanyak dengan label langsung (warna lolos validator dataviz terang & gelap); di ponsel batang selebar kartu. Header tabel pendaftar & pemenang jadi tombol dengan `aria-sort` (dulu `<th onClick>`); komponen bersama `sections/tableParts.tsx`. Panggung undian navy + pita AKHLAK, dialog pemenang/reset/hapus/poster di `Dialog` (reset & hapus = `alertdialog`, varian tombol baru `danger`), toast pendaftar baru tanpa emoji. Alat uji baru `scripts/ui/adminSession.mjs` (sesi admin tiruan + data sintetis) dipakai `ui-stats.mjs` (19 cek) & `look-stats.mjs`. **Temuan untuk Fase 4:** bila penyimpanan pemenang gagal, dialog tetap memberi selamat ("Simpan & tutup") walau toast error muncul — perilaku lama.

**Catatan Admin tahap A (2 Des):** kerangka konsep B: `AdminHeaderBar` (judul, akun & peran yang login — `adminProfile` kini di context, status sinkron, aksi Laporan LPJ/Backup/Pulihkan/Sinkron/Keluar tanpa emoji; logika backup & restore tidak berubah), `AdminSummaryBar` (5 tile bento beraksen AKHLAK; perhitungan tetap), `AdminTabNavigation` (sidebar 280 px berkelompok Organisasi / Acara & formulir / Konten / Sistem, `data-admin-tab` + `aria-current`; di ponsel tombol "Menu" membuka `Dialog`), `AdminToast` (dipakai juga di login), login baru (hero navy, label tertaut, tombol lihat password beraria). Layout: `.admin-portal-wrapper` (max 1320 px, `admin` di `FULL_BLEED_TABS`) → header, ringkasan, grid sidebar | isi tab; dialog tetap anak langsung wrapper agar aturan cetak LPJ (`.admin-portal-wrapper > *:not(.executive-report-modal)`) tetap berlaku. Isi tab masih gaya lama sampai tahapnya. Uji `scripts/ui/ui-admin.mjs` (12 cek).

**Catatan Admin tahap B (2 Des):** blok bersama `src/admin/AdminUi.tsx` — `AdminPanel`, `AdminFormBox`, `AdminField` + `fieldProps()` (label tertaut, `aria-invalid`, pesan error), `AdminListHeader`, `AdminSearch`, `AdminSelect`, `AdminList`/`AdminRow`, `RowAction` (danger), `AdminEmpty`, `StatusChip`, `Switch` (`role="switch"`), `AdminFilePick` + `PendingFileNote`. Tab FAQ, Aset, Visibilitas (semua sakelar; pengumuman dalam satu kotak), Kudos & Aspirasi (kategori/status aspirasi dari `components/aspirasi/useAspirasi.jsx`, satu sumber dengan halaman publik; tanggapan pengurus jadi textarea berlabel) ditulis ulang; logika simpan/CSV/filter tetap. Error form dibaca dari `formErrors` (tidak lagi `renderFieldError`). `ui-admin.mjs` kini 19 cek.

**Catatan Admin tahap C (2 Des):** Departemen, Periode, Divisi, Jabatan & kuota, dan Pengurus ditulis ulang di atas `AdminUi`. Logika dipertahankan apa adanya: hapus departemen diblokir dengan toast bila masih dipakai RSVP; hapus jabatan tetap lewat `canDeleteRole` → dialog hapus (blokir bila ada pengurus); kolom divisi pengurus hanya muncul untuk jabatan per divisi; ringkasan kuota per periode di form (penuh = chip emas, bukan merah, karena bukan error); semua ekspor CSV sama. Tabel jabatan diganti baris kartu (ramah ponsel). Opsi "Wajib memilih divisi" kini `Switch`. Foto pengurus di daftar admin memakai background-image seperti halaman publik. Harness uji: `adminSession.mjs` kini meloloskan GET storage apa adanya (sebelumnya gambar biner rusak karena dibaca sebagai teks; hanya di uji). `ui-admin.mjs` kini 36 cek (label, validasi tanpa tulis, baris edit/hapus per tab, kuota, kolom divisi bersyarat).

**Catatan Admin tahap D (2 Des):** tab Acara dipecah jadi `EventForm`, `EventsPanel` (daftar/kalender lewat `Segmented`; `EventCalendarView` dipakai bersama halaman publik, tidak diubah), dan `RsvpPanel` (panel terpisah `#admin-rsvps`; "Lihat RSVP acara ini" menyetel filter lalu menggulir ke panel). Validasi tanggal mulai/berakhir, kuota RSVP bersyarat (kini `Switch`), status publik/draf, CSV RSVP tetap. Galeri: format waktu lewat `Segmented` dalam `fieldset`, pratinjau "Tampil di situs" `aria-live`, foto & folder dokumentasi masing-masing `fieldset` berlabel. `AdminPanel` kini memasang `id` pada section (sebelumnya hanya untuk judul). `AdminFilePick` menerima `multiple`. Daftar album **tidak** menampilkan sampul: foto asli 3–6 MB per berkas (sekitar 48 MB per halaman admin) → **temuan Fase 4: kompres/buat thumbnail saat unggah** (berlaku juga untuk halaman Galeri publik). `ui-admin.mjs` kini 46 cek (+ tidak ada id ganda).

**Catatan Admin tahap E (2 Des):** Formulir dipecah jadi `FormCreator` (logika simpan, templat pertanyaan bawaan, dan peringatan pengalihan koneksi acara dipindah apa adanya; semua opsi jadi `Switch`, pilihan acara & undian hanya muncul bila terhubung) dan `FormList` (aksi salin tautan, WhatsApp, buka/tutup, umumkan, edit, hapus di baris bawah kartu lewat `AdminRow actionsBelow`). Data pendaftaran: filter status jadi `Segmented`, status seleksi & catatan pengurus kini select/input berlabel per baris, isian ditampilkan sebagai `dl`. **Perbaikan bug lama:** saat filter tidak cocok, pesan kosong dulu tidak muncul bila tabel lama `applications` berisi; kini selalu muncul. Impor `soundFx` yang tak terpakai dibuang. `ui-admin.mjs` kini 53 cek.

**Catatan Admin tahap F (3 Des):** Semua dialog admin kini memakai `Dialog` dari `src/ui` (portal ke body, focus trap, Escape, `aria-modal`). Edit item: kerangka `EditItemModal` (fungsi simpan disalin apa adanya; ukuran `xl` 980px untuk acara/galeri/formulir) dan 11 form `edit/*Fields.tsx` dengan label tertaut (`edit-<jenis>-<field>`), `Switch`, `AdminFilePick`, dan `PendingFileNote`. Helper `edit/editKit.ts` (`patcher`). Pembangun pertanyaan formulir: daftar `ol` yang bisa diseret, tombol naik/turun ber-`aria-label`, label per pertanyaan; cek duplikat “jawaban unik” dan konfirmasi hapus pertanyaan tetap seperti dulu. Konfirmasi hapus: `role="alertdialog"`, tombol Batal mendapat fokus pertama; kasus terblokir menampilkan “Mengerti”. Laporan LPJ: dialog `xl` dengan 4 ringkasan, tabel bercaption dan baris total; CSS cetak diganti menjadi `body:has(.executive-report-modal) > *:not(.executive-report-modal)` (dialog ada di portal), panel mengalir statis di kertas, tombol tutup dan kontrol `no-print` disembunyikan. `Dialog` mendapat prop `overlayClassName`. Kelola admin: memakai `AdminPanel/AdminFormBox/AdminRow`, galat validasi per field, dan `window.confirm` cabut akses diganti dialog. **Kode mati dibuang:** `OrgRolesModal`, `RoleFormModal`, `RoleDeleteWarningModal` beserta state & handler-nya di `AdminPortal.jsx` (tidak pernah bisa dibuka). `ui-admin.mjs` kini 94 cek (11 dialog edit, 6 dialog hapus, pembangun formulir, LPJ termasuk mode cetak, kelola admin); `look-admin.mjs … dialogs` memotret semua dialog.

**Catatan Bagian 11, audit axe (3 Des):** `scripts/ui/ui-axe.mjs` menjalankan axe-core (aturan WCAG 2.0/2.1/2.2 A & AA) pada 12 tampilan publik (terang/gelap × 1440/440), 14 tab admin, 6 dialog edit, dialog hapus, laporan LPJ, dan statistik acara (terang & gelap), serta admin versi ponsel (beranda + menu). Hasil: **0 pelanggaran**. Temuan yang diperbaiki: (1) kontras: `text-navy` (#2f6fd6 di mode gelap, 3,6:1) dipakai sebagai warna teks; dibuat token teks `navy-ink` (terang #0a3e80, gelap #86b0f2 ≥ 6,7:1) dan 18 pemakaian `text-navy` diganti `text-navy-ink`; angka di menu aktif sidebar admin kini di atas latar hitam 25% (≥ 7,4:1). (2) *Label in Name* (WCAG 2.5.3): tombol logo, tombol Cari (nama “Cari di situs”, `aria-keyshortcuts`), tombol apresiasi kudos (“Apresiasi: n”, status lewat `aria-pressed`), tautan unduh aset, tombol hapus departemen yang terblokir, dan tombol Umumkan di Formulir kini memuat teks yang terlihat. axe tidak menguji semuanya (alur keyboard penuh, pembaca layar); itu masuk matriks Fase 5.

### Fase 4 — Fitur (mulai 3 Des)

| Tahap | Isi | Status |
|---|---|---|
| 4A | Perbaikan undian (selamat hanya setelah tersimpan) · kompresi foto + thumbnail saat unggah · backfill 11 album lama | ✅ (3 Des) |
| 4B | Fitur tanpa skema baru: ganti password admin, AKHLAK Champion bulanan, dasbor dampak program | ✅ (3 Des) |
| 4C | Fitur dengan skema baru — **disetujui pemilik 3 Des**: ✅ 4C-1 kecualikan peserta dari undian doorprize · ✅ 4C-2 moderasi & rate limit kudos · ✅ 4C-3 log aktivitas admin · ✅ 4C-4 check-in QR + e-sertifikat · ✅ 4C-5 pulse survey (eNPS) + dashboard | ✅ |

**Catatan 4A (3 Des):** (1) **Undian:** `handleAddLuckyDraw` kini mengembalikan hasil `persist` (upsert berdasarkan id, aman diulang); `useEventRegistrationStats` menunggu hasil itu (`drawSaveState` idle/saving/saved/error). Dialog pemenang: saat menyimpan → “Menyimpan…”, tidak bisa ditutup; tersimpan → “Selamat kepada pemenang” + konfeti + “Tutup”; gagal → `alertdialog` “Hasil undian belum tersimpan” + `Notice` + “Coba simpan lagi” / “Tutup tanpa menyimpan”. (2) **Foto:** `utils/imageCompress.ts` (canvas, orientasi EXIF, JPEG; tidak memperbesar; kembali ke berkas asli bila tak bisa didekode atau tidak lebih kecil). `uploadGalleryPhoto`: foto maks 2048 px q0,82 + thumbnail 640 px q0,78 di `gallery/thumbs/<nama sama>`; nama berakhiran `__t.jpg` agar URL thumbnail bisa diturunkan tanpa kolom baru (`utils/galleryThumb.ts` + uji unit); thumbnail diunggah lebih dulu sehingga foto bertanda selalu punya thumbnail. `uploadMemberPhoto`: maks 800 px. Aset brand & berkas pendaftar tidak dikompres. Hapus foto bertanda ikut menghapus thumbnailnya. Sampul kartu album & strip thumbnail galeri publik serta pratinjau di dialog edit memakai thumbnail; foto lama (tanpa tanda) tetap memakai berkas asli. Contoh uji: 7,08 MB → 559 KB (+ thumbnail 16 KB); foto profil → 42 KB. Harness: `adminSession.mjs` opsi `fakeWrites` (tabel atau `'storage'`) menjawab penulisan secara lokal untuk menguji jalur sukses — tidak ada permintaan yang keluar dari browser. Uji baru `ui-upload.mjs` (8 cek); `ui-stats.mjs` kini 24 cek (jalur gagal dan sukses). **Backfill foto lama (3 Des, disetujui pemilik):** backup manual `supabase-backup-MANUAL-2026-12-02_183518` (terverifikasi dapat didekripsi) → `scripts/backfill-gallery-thumbs.mjs --apply` (sharp, `npm i --no-save sharp`; kunci service diambil lewat Management API, hanya di memori): 22 foto di 11 album dibuatkan salinan 2048 px + thumbnail 640 px bertanda `__t`, URL di `galleries.photos` diganti. **Foto asli tidak dihapus** (masih di `gallery/`, 129,9 MB); salinan baru 6,1 MB + thumbnail 0,8 MB. Jumlah baris tetap (galleries 11, foto 22); 66 URL (baru, thumbnail, asli) dicek 200. Halaman Galeri live: 0,57 MB gambar (dulu puluhan MB). Pemetaan URL lama → baru ada di backup tersebut (kolom `photos` lama). Catatan: tombol Unduh di penampil kini mengunduh versi 2048 px; resolusi penuh tetap lewat tautan folder dokumentasi album.

**Catatan 4B (3 Des):** (1) **Ganti password:** tombol "Ganti password" di `AdminHeaderBar` → `admin/ChangePasswordDialog.tsx` (react-hook-form + zod `passwordChangeSchema`: password lama wajib, baru ≥ `PASSWORD_MIN` 10 karakter berisi huruf & angka, beda dari yang lama, konfirmasi cocok; uji `passwordChange.test.ts`). `changeOwnPassword()` di `lib/supabase.ts` memverifikasi ulang password lama lewat `signInWithPassword` lalu `updateUser`; galat `same_password`/`weak_password` diterjemahkan. Ada input username tersembunyi untuk pengelola password. Harness: CORS kini mengizinkan PUT. (2) **AKHLAK Champion bulanan:** `components/kudos/kudosChampions.ts` (uji 6) — `monthlyChampions()` per bulan WIB (urutan: jumlah kudos → like → nama) + riwayat 6 bulan; `allTimeChampions()` (kini "Juara sepanjang masa"). **Perbaikan bug lama:** kategori teratas juara dulu diambil dari kudos pertama, kini nilai yang paling sering. Bagian baru `MonthlyChampion` di halaman Kudos (hero navy + pita AKHLAK; kosong → ajakan "Kirim kudos"; riwayat bisa diklik untuk memfilter dinding). `ui-kudos-aspirasi.mjs` kini 27 cek. (3) **Dasbor dampak program:** tab admin baru `impact` (grup Acara & formulir, khusus super admin) → `admin/tabs/ImpactTab.tsx` + modul murni `admin/impact/impactStats.ts` (uji 7). Peserta acara = pendaftar formulir yang terhubung ke acara, atau RSVP bila tidak ada formulir (sumber yang sama dengan halaman statistik); departemen dicocokkan lewat nama/id/kode, sisanya masuk "Lainnya / tidak diisi"; semua departemen tetap tampil walau 0. KPI: acara selesai, total peserta, departemen terjangkau (n / 13), RAB per peserta — **hanya dari acara yang punya data peserta** (agar acara tanpa formulir/RSVP tidak menggelembungkan angka; keterangan menyebut total RAB). Grafik batang satu warna terurut, tabel per acara bercaption, CSV `dampak-periode-<kode>.csv`. `ui-admin.mjs` kini 103 cek (15 tab), `ui-axe.mjs` 110 cek. Unit test total 52.

**Catatan 4C-1 & 4C-2 (3 Des):** backup `supabase-backup-MANUAL-2026-12-02_213720` (database terverifikasi didekripsi; jumlah baris cocok) sebelum migrasi. Setiap migrasi diuji dulu sebagai *dry-run* di produksi (migrasi + skenario dalam satu transaksi yang diakhiri error sengaja → rollback), lalu diterapkan. `npm run test:rls` kini menjalankan **semua** berkas `supabase/migrations/*.sql` berurutan (masing-masing dua kali) di PGlite + cek 4C (66 cek). (1) **Kecualikan peserta undian** — `20261203000000_draw_exclusion.sql`: `submissions.draw_excluded` (default false) + `draw_excluded_at`. Halaman undian: panel "Peserta undian" (cari, saring Semua/Siap diundi/Dikecualikan/Sudah menang, kotak centang + aksi massal "Kecualikan dari undian"/"Ikutkan lagi", aksi per baris, paginasi), tile "Dikecualikan"; "Siap diundi" dan batas jumlah pemenang langsung berkurang. Pendaftar ganda (nama + identitas sama) = satu kandidat; pengecualian berlaku ke semua pendaftarannya. Pemenang tetap berstatus "Sudah menang". Logika di `registration-stats/drawPool.ts` (uji 4); `App.handleSetDrawExclusion` menyimpan lewat `saveRows`. `ui-stats.mjs` kini 36 cek; axe ikut mengaudit tampilan undian. (2) **Moderasi & rate limit kudos** — `20261203010000_kudos_moderation_rate_limit.sql`: `kudos.status` (`published`/`pending`/`hidden`, default `published`) + `moderated_at`; policy baca publik `status = 'published' OR is_admin()`; like hanya untuk kudos tayang. Setelan `page_settings.kudos_moderation` `{"mode":"pre"}` = kudos baru menunggu persetujuan (default mati = langsung tayang). Rate limit di `submit_kudos`: kunci = SHA-256(IP `cf-connecting-ip` + tanggal WIB) — IP mentah tak disimpan, log `kudos_rate_log` (privat) dihapus setelah 24 jam; maks 3/10 menit & 10/hari per klien, 60/10 menit seluruh situs; pesan sama untuk penerima sama dalam 24 jam ditolak (`DUPLICATE_KUDOS`). Sudah dicek: gateway Supabase meneruskan `cf-connecting-ip` (bila IP tak terbaca, batas per klien dilewati agar pengunjung tidak saling memblokir). Klien: halaman publik/pencarian/Beranda hanya memakai kudos tayang (admin yang login membaca semua lewat RLS); tab admin Kudos: sakelar "Tinjau kudos sebelum tayang", filter status, aksi Setujui/Sembunyikan/Tayangkan lagi, kolom Status di CSV; tile ringkasan menyebut jumlah yang menunggu; LPJ menghitung kudos tayang saja; pesan galat `RATE_LIMITED`/`DUPLICATE_KUDOS`; dialog & pesan sukses menyesuaikan mode tinjau. Harness: opsi `fakeRpc` (jawab RPC tulis secara lokal). Uji baru `ui-moderation.mjs` (19 cek).

**Catatan 4C-3, 4C-4 & 4C-5 (3 Des):** backup `supabase-backup-MANUAL-2026-12-02_215744` (sebelum 4C-3/4C-4) dan `supabase-backup-MANUAL-2026-12-02_223114` (sebelum 4C-5), keduanya terverifikasi didekripsi; dry-run di produksi lalu diterapkan; jumlah baris data lama tidak berubah. `test:rls` kini 110 cek. (3) **Log aktivitas admin** — `20261203020000_admin_activity_log.sql`: tabel `admin_activity_log` (siapa/kapan/aksi/tabel/id/label/**nama** kolom yang berubah — isi kolom tidak disimpan), trigger `trg_admin_activity` di 17 tabel (+ `pulse_surveys` dari 4C-5); hanya perubahan oleh pengguna login yang dicatat, update tanpa perubahan diabaikan; hanya super admin yang bisa membaca, tidak ada grant tulis; retensi 1 tahun. Tab admin "Log aktivitas" (Sistem): filter bagian/aksi/admin, pencarian, dikelompokkan per hari WIB, CSV, muat lebih lama. `backup-db.cjs` ikut mencadangkannya. (4) **Check-in QR + e-sertifikat** — `20261203030000_check_in_certificates.sql`: `checked_in_at` di `submissions` & `event_rsvps`; `events.certificate_enabled` (default mati) + nama/jabatan penanda tangan; RPC `check_in_registration` (admin acara; cocok ID pendaftaran, kolom indeks pencarian, atau NIP berdasarkan digit; atomik, `checked_in`/`already`/`not_found`), `undo_check_in`, dan `get_certificate` (publik; nama hanya dikembalikan bila sertifikat aktif DAN peserta sudah check-in). Tautan formulir↔acara memakai `forms.event_id` atau format lama `fields[0]._eventId`. Klien: QR pendaftaran (`shared/RegistrationQr`) di halaman sukses formulir, pelacak status, dan sukses RSVP; tampilan "Check-in" di halaman statistik acara (kamera: BarcodeDetector, fallback `jsqr` dimuat saat dibutuhkan; input ID/NIP; progres; daftar hadir dengan saring/cari/batal/tandai hadir; CSV; tautan sertifikat); halaman `?sertifikat=<id>` (status sah/belum check-in/belum dibuka/tidak ditemukan, pratinjau A4 2480×1754, unduh PDF/PNG, salin tautan verifikasi, QR verifikasi di sertifikat); editor acara: fieldset "E-sertifikat kehadiran". Uji: `checkin/attendance.ts` (3), `ui-checkin.mjs` (38 cek, termasuk RSVP → QR). Harness `fakeRpc` kini juga bisa menjawab RPC baca. (5) **Pulse survey (eNPS)** — `20261203040000_pulse_survey.sql`: `pulse_surveys` (super admin kelola; publik hanya baca yang dibuka) dan `pulse_responses` (skor 0–10, komentar & departemen opsional; tanpa nama/email/IP; `respondent_key` = SHA-256(survei + ID perangkat acak) untuk mencegah jawaban ganda, **tidak bisa dibaca dari klien** lewat grant per kolom). RPC `submit_pulse` (survei harus dibuka & belum lewat tenggat; batas situs 300/10 menit; sengaja tanpa batas per IP karena pegawai berbagi IP kantor; `SURVEY_CLOSED`/`ALREADY_RESPONDED`). Kartu survei tampil di halaman Aspirasi saat ada survei dibuka. Tab admin "Pulse survey" (Konten, super admin): buat/ubah/buka/tutup (satu survei dibuka pada satu waktu), hapus hanya bila belum ada jawaban; dashboard eNPS + kategori, grafik sebaran 0–10 (skala divergen merah/abu/hijau dengan label; tabel untuk pembaca layar), per departemen (disamarkan bila < 5 jawaban, juga di CSV), tren antarsurvei, komentar, CSV. Logika di `pulse/enps.ts` (uji 6); `ui-pulse.mjs` (34 cek).

### Fase 5 — Uji Master Checklist (3 Des) ✅

| Tahap | Isi | Status |
|---|---|---|
| 5A | Runner `e2e/` (puppeteer-core + Chrome for Testing), 4 matriks, audit visual otomatis (overflow, teks terpotong, kontras, id ganda), skenario publik 37–80 | ✅ |
| 5B | Skenario portal 1–36 + closing loop 81–87, mode admin palsu/nyata, `cleanup.mjs`, `report.mjs`, Google Sheet hasil | ✅ (mode nyata 3 Des) |

**Hasil akhir di produksi, mode admin NYATA (3 Des, 87 skenario × 4 matriks = 348):** Pass 338 · Fail 0 · N/A 4 (#74: desain Fase 3 tidak lagi memakai loop logo) · Manual 6 (#71 → #84, #30 di dua matriks ponsel: kudos ditolak **rate limit harian server** 10/hari per jaringan karena semua run hari itu dari satu IP — fitur 4C-2 bekerja; ulangi `node e2e/run.mjs --matrix mobile-light,mobile-dark --cases 70,71,84,30,32 --writes` setelah 00.00 WIB). Web Light & Web Dark lulus 86/86 (+N/A). Hasil di Google Sheet "CNT IT APD · Hasil Uji Master Checklist (Fase 5)" di Drive pemilik (tab Hasil Uji + Ringkasan berumus). Sebelum run: backup `MANUAL-2026-12-03_024310` (terverifikasi didekripsi). Sesudah run + `cleanup.mjs --apply`: jumlah baris produksi sama persis dengan sebelum (log aktivitas 0, lampiran uji 0).

**Insiden selama run (3 Des, sudah dipulihkan):** runner awalnya memakai URL foto galeri produksi sebagai tautan foto album/aset uji; menghapus album uji lewat portal ikut menghapus berkas storage yang dirujuk → 1 foto galeri (`gallery/d11c1999-…_IMG_5251__t.jpg`) + thumbnail-nya hilang. Keduanya dipulihkan dari backup 02.43 UTC ke path yang sama (HTTP 200, ukuran identik). Akar masalah ditutup di dua sisi: runner memakai gambar statis situs, dan aplikasi tidak lagi menghapus berkas yang masih dirujuk baris lain (lihat bug 1 di bawah). Temuan lama terpisah: pratinjau aset `assets/1793748074808_01-APD_Master_Brand_Logo.png` sudah tidak ada di storage sebelum run (tidak ada di backup 02.43); berkas bernama sama ada di `public/assets/CNT_IT_APD_LOGO_SUITE/` — menunggu keputusan pemilik untuk diunggah ulang.

**Bug aplikasi yang ditemukan & diperbaiki (Fase 5):** (1) **berkas storage bersama** — hapus/ganti foto album, foto personel, berkas aset, lampiran isian kini hanya menghapus berkas bila tidak dirujuk baris lain (`utils/mediaRefs.ts`, 5 uji); (2) **lampiran pendaftar** di tab Data pendaftaran terunduh dengan nama asli (`?download=<nama>`, `utils/urlUtils.storageDownloadUrl`, 4 uji; dulu atribut `download` diabaikan lintas domain); (3) pesan `RATE_LIMITED` tidak lagi menjanjikan "beberapa menit lagi" (batas harian); (4) header meluap di 1366 px; palet pencarian `role=dialog` + `aria-modal` + input berlabel, Enter membuka hasil pertama; tombol tutup banner berlabel; (5) id ganda `admin-tenure` → `admin-tenures`; (6) label form edit portal 1:1 dengan form tambah + kode tahun read-only; (7) tautan foto galeri wajib HTTPS.

**Cara menjalankan:** lihat `e2e/README.md`. Ringkas: `npm i --no-save puppeteer-core axe-core sharp`; mode palsu (aman, semua tulisan dijawab di browser): `node e2e/run.mjs --matrix all` → `node e2e/report.mjs`. Mode nyata: `E2E_ADMIN_EMAIL`/`E2E_ADMIN_PASSWORD` di `.env`, **backup dulu** (`gh workflow run daily-backup.yml`, verifikasi dekripsi), catat jumlah baris, `node e2e/run.mjs --matrix all --writes`, lalu `node e2e/cleanup.mjs --apply` (baris "UJI OTOMATIS", log aktivitas uji, berkas `lampiran-uji.pdf`) dan bandingkan jumlah baris. #6 (ganti periode aktif) dan #33 (pulihkan backup) selalu mode palsu. Setiap halaman uji dibuka di konteks incognito sendiri (sesi/cache tidak bocor antarhalaman/matriks). **Jangan pernah** memakai URL berkas storage produksi sebagai data uji.

**Keamanan (3 Des):** `BACKUP_PASSPHRASE` CNT dirotasi (nilai lama sempat tercetak di output sesi pengembangan, tidak ke layanan luar); artefak lama dihapus kecuali `MANUAL-2026-12-02_183518` (berisi pemetaan URL foto Fase 4A, kedaluwarsa ±1 Jan 2027; passphrase lamanya hanya di catatan pribadi pemilik).

**Tambahan 4 Des (migrasi `20261204010000`, `20261204020000`, OK pemilik):** (1) **Absen otomatis per formulir**: sakelar "Kiriman di hari acara otomatis tercatat hadir" (`forms.auto_check_in`, default mati). `submit_form` mengisi `checked_in_at = now()` bila opsi aktif, formulir terhubung ke acara, dan tanggal hari ini (WIB) ada di rentang tanggal acara (`is_event_day_wib`); di luar itu tetap pendaftaran biasa. E-sertifikat otomatis terbit (hanya butuh `checked_in_at` + `certificate_enabled`). Klien hanya meniru aturan tanggal untuk keterangan (`utils/eventDay.ts`). (2) **"Terakhir diubah" macet di waktu dibuat**: `updated_at` hanya punya DEFAULT dan upsert aplikasi tidak mengirimnya → trigger `trg_touch_updated_at` (BEFORE UPDATE, 18 tabel, hanya bila isi baris berubah). Data lama tidak diubah. (3) `verify-backup` memulihkan hanya kolom yang ada di backup (kolom baru memakai DEFAULT). Uji: RLS 135/135, vitest 96/96, ui-admin 110, ui-checkin 38, ui-axe 126, ui-csp 37. Backup sebelum migrasi `MANUAL-2026-12-03_203823` terverifikasi. Deploy `index-CvLFWEnH.js`.

**7 Des — kuota Supabase & Dependabot:** organisasi Supabase "Gahasa Purbaa" (paket Free, berisi CNT + gahasa-finance) melewati **Cached Egress 7,8/5 GB** di siklus 27 Nov–27 Des; masa tenggang sampai 3 Jan 2027 (setelah itu respons 402 bila masih di atas kuota). Tidak ada tagihan (Free tidak ditagih kelebihan); kuota reset tiap siklus. Penyebab: run uji 2–3 Des mengunduh ribuan foto storage (tiap halaman di konteks incognito baru, cache mati; foto saat itu masih ukuran asli ±3 MB). Perbaikan: `scripts/ui/storageGuard.mjs` dipasang di semua uji browser (`8edb3f8`), foto storage diganti placeholder 267 byte; `REAL_PHOTOS=1` untuk mematikan. Sesi admin palsu kini membaca kolom publik `members` saja (sejak migrasi `20261204030000`). Dependabot PR #1 (dompurify 3.4.17 → 3.5.1, 2 advisory) diuji (build, vitest 98, RLS 140, ui-organization 15, ui-csp 37) lalu di-merge, live `index-BGVo7G8X.js`. **Tindak lanjut:** cek Usage Supabase setelah 27 Des.

**Cara kerja yang terbukti aman untuk memindah halaman:** pindahkan logika komponen lama apa adanya ke hook (`useXxx.jsx`, return semua nilai), lalu tulis markup baru `.tsx` yang memakai hook itu (`useXxx(props as any) as Record<string, any>`); daftar semua perilaku JSX lama dulu agar tidak ada yang hilang (tombol, banner, keadaan kosong/tutup/penuh, deep link). Hapus file lama setelah build lulus.

**Catatan:** hanya ada 1 acara (Townhall 17 Nov, sudah lewat) sehingga filter bawaan "Mendatang & berjalan" kosong — perilaku sama dengan versi lama. Perbaikan zona waktu WIB (bapekkris `f745aca`) masih belum dibawa.

> **✅ Selesai (28 Nov 2026, 02.25 WIB):** `SUPABASE_MGMT_TOKEN` lama dicabut (401). Token baru dibuat dari **akun Supabase pemilik project CNT** (berbeda dari akun bapekkris & quick-drop), dipasang di `.env` laptop rumah dan secret GitHub; backup manual 02.23 WIB sukses dan didekripsi (95 baris = 94 data + 1 admin). Laptop kantor: ambil token baru dari drop QuickDrop "TOKEN SUPABASE BARU".

## 7. Fase berikutnya (ringkas)

- **Fase 2 — Arsitektur:** TypeScript bertahap, React Router (tombol Back; format link `/?event=`, `/?form=`, `/?gallery=`, `/?stats=`, `/admin` dipertahankan), TanStack Query (ganti polling 12 dtk + realtime semua tabel yang memuat ulang total — ±80 request per 30 dtk per pengunjung), pecah `AdminPortal.jsx` (16.210 baris, 168 `useState`), zod + react-hook-form, Vitest.
- **Fase 3 — Redesign:** gaya editorial korporat (navy Mandiri, emas hemat, aksen 6 warna AKHLAK) menggantikan starfield/gradasi pelangi; Bahasa Indonesia konsisten; Beranda dipangkas (5.100 px desktop / 9.100 px ponsel), FAQ ke halaman sendiri, Kudos & Aspirasi dipisah; skeleton loading; Admin bergaya dashboard; axe WCAG AA 0 pelanggaran (sekarang hanya 3 atribut `aria-`, 3.022 inline style, 246 baris berisi emoji).
- **Fase 4 — Fitur:** Kudos AKHLAK (moderasi, rate limit, AKHLAK Champion bulanan, kartu kudos), pelacak Aspirasi dengan status & balasan, check-in QR + e-sertifikat, pulse survey pasca-acara (eNPS) + dashboard, dashboard dampak program (partisipasi per 13 departemen, RAB vs realisasi, LPJ), pengingat .ics, ganti password admin, log aktivitas, statistik pengunjung tanpa cookie, arsip newsletter/podcast Creative Media.
- **Fase 5 — Uji Master Checklist** ✅ 3 Des (mode nyata, lihat Fase 5 di atas) (`Master_Test_Checklist_CNT_IT_APD.xlsx` di root): 4 matriks (Web Light/Dark 1366×900, Mobile Light/Dark iPhone 17 Pro Max), audit visual, runner disimpan **di repo** (`e2e/`), hasil ke Google Sheet.
- **Fase 6 — Rilis:** ~~domain kustom/whitelist~~ tidak diperlukan (keputusan pemilik 3 Des: pengembangan hanya di laptop pribadi, pengurus membuka situs dari ponsel lewat jaringan pribadi), pemberitahuan privasi UU PDP untuk pengumpulan NIP, soft launch ke pengurus, README & CLAUDE.md baru.
  - **Pemberitahuan privasi (UU PDP) ✅ 3 Des:** halaman `/#privasi` (`src/components/privacy/PrivacyPage.tsx`, tautan di footer). Keputusan pemilik: kontak lewat Aspirasi kategori **"Permintaan Data Pribadi"** (privat, tidak tampil di papan, wajib nama + NIP/ID pendaftaran, tanggapan ≤ 3 × 24 jam; tautan `/?kategori=data-pribadi#aspirasi`); retensi **tidak dihapus otomatis**, dihapus atas permintaan; formulir pendaftaran punya **kotak persetujuan wajib** — waktu centang tersimpan di `submissions.data._privacyConsentAt` (ISO; portal & CSV menampilkannya sebagai "Persetujuan privasi"); RSVP, kudos, aspirasi, FAQ, dan pulse cukup teks + tautan (`PrivacyHint`). Ubah `PRIVACY_EFFECTIVE_DATE` bersama isi halaman bila pemrosesan berubah.
  - **Keputusan pemilik atas risiko (3 Des):** retensi tetap "tidak dihapus otomatis" (dihapus atas permintaan); penyimpanan di Supabase Singapura **sudah dikonfirmasi aman** oleh pemilik; password admin tidak perlu diganti; pengurus sudah diinfokan (soft launch ✅).
  - **Aspirasi privat di sisi server ✅ 3 Des:** migrasi `20261203050000_private_aspirasi_category.sql` (disetujui pemilik, diterapkan setelah backup MANUAL-2026-12-03_060418): `submit_aspirasi` selalu menyimpan kategori "Permintaan Data Pribadi" dengan `is_public=false`, `get_public_aspirasi` tidak pernah mengembalikannya; diuji di `rls.test.mjs`.
  - **Audit keamanan & data ✅ 3 Des (sore)** — sama dengan Bapekkris/QuickDrop/Gahasa Finance:
    - Cek Status tidak lagi mengirim isi formulir (migrasi `20261203060000`), indeks 9 FK, search_path 2 fungsi dikunci (`20261203070000`), 5 kolom tak terpakai dihapus (`20261203080000`: `sort_order` kudos/aspirasi/event_rsvps/lucky_draws, `members.color`). Semua disetujui pemilik, backup dulu.
    - Supabase Auth: pendaftaran publik ditutup, password admin baru min 8 + huruf besar/kecil/angka. Sisa advisor: fungsi SECURITY DEFINER yang memang publik (RPC kiriman/baca publik), `kudos_rate_log` tanpa policy (sengaja, hanya lewat RPC), HIBP (paket Pro).
    - Netlify: header X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy (kamera untuk check-in), CSP frame-ancestors/base-uri/object-src/form-action.
    - GitHub: Dependabot alerts + security updates aktif (0 alert), `master` terlindungi dari force-push/hapus, secret scanning + push protection aktif (0 alert); `.env` lama di riwayat hanya berisi URL + anon key publik. Workflow backup: actions v6, Node 22, cron 19:23 UTC, izin minimal, keepalive, rekonsiliasi storage harian (laporan).
    - **Push migrasi = langsung diterapkan** (integrasi GitHub Supabase ke `master`).
    - Storage: 44 foto asli galeri yang tidak dirujuk lagi dihapus atas permintaan pemilik. **Insiden:** kueri yatim pertama ikut menghapus 22 thumbnail `gallery/thumbs/…` (path diturunkan dari foto `__t`, tidak tersimpan di DB); dipulihkan dari backup MANUAL-2026-12-03_065538 dalam ±20 menit, galeri dicek tanpa gambar rusak. `scripts/reconcile-storage.cjs` kini menganggap thumbnail dirujuk bila foto induknya dirujuk (ada unit test).
    - Backup: `npm run verify:backup` (dekripsi di memori + pulihkan ke PGlite, 21 tabel cocok).
  - **Catatan pemilik di QuickDrop (3 Des sore):**
    - **Bagikan WhatsApp dengan gambar, tanpa deskripsi** (semua tombol WA: galeri, lightbox, acara, formulir publik, Formulir di admin): `src/utils/shareWa.ts` + `shareTargets.ts`. Di ponsel/tablet memakai Web Share API dengan 1 gambar + keterangan singkat (judul, waktu, tautan): album → sampul (thumbnail lewat `/storage-proxy`), acara → poster agenda ber-QR, formulir → poster QR (generator yang sama, tanpa deskripsi). Gambar disiapkan saat tombol disentuh/hover/fokus (cache) karena browser hanya mengizinkan share tepat setelah ketukan; bila gagal/terlalu lama → `wa.me` teks. Desktop tetap `wa.me` teks (WhatsApp menampilkan pratinjau og-preview). Uji: `scripts/ui/ui-share-wa.mjs`, `src/utils/shareWa.test.ts`.
    - **Catatan per isian** di pembuat formulir ("Catatan untuk pendaftar", opsional, maks 300 karakter, disimpan di `forms.fields[].notes`, tanpa migrasi): tampil kecil di bawah label, ditautkan `aria-describedby`.
    - **Database kosong:** situs tetap jalan (uji `scripts/ui/ui-empty-db.mjs`, 4 matriks, semua bacaan dijawab kosong). Perbaikan: Galeri tidak lagi menampilkan dua keadaan kosong.
    - Permintaan mengatur undian agar nama tertentu selalu menang **ditolak** (undian harus adil; jangan diterapkan).
  - **Disamakan dengan QuickDrop/Gahasa Finance/Bapekkris (3 Des malam):** CSP ketat `default-src 'self'; script-src 'self'` (skrip tema dipindah dari inline ke `public/theme-init.js`; zod `jitless` agar tidak mencoba `new Function`; gaya inline tetap diizinkan untuk ekspor html2canvas/jsPDF; gambar https apa pun karena admin bisa menempel URL foto luar), HSTS + HTTP→HTTPS 301, path repo (`.env`, `.git`, `src/`) hanya mengembalikan halaman aplikasi, tanpa source map, token Actions default read, 0 webhook/deploy key, `tsc --noUnusedLocals` 0, rekonsiliasi storage membaca semua tabel public (bukan daftar tetap). Uji: `scripts/ui/ui-csp.mjs`. Performance Advisor: migrasi `20261203090000_rls_policy_performance.sql` (disetujui pemilik, backup MANUAL-2026-12-03_083952) memecah policy admin `FOR ALL` jadi INSERT/UPDATE/DELETE, menggabungkan INSERT FAQ, `(select auth.uid())` di admin_profiles — hak akses sama; 12 INFO `unused_index` = indeks FK baru (sengaja dipertahankan).
  - **CodeQL code scanning** aktif (default setup, 3 Des malam; JS/TS + Actions, tiap push + mingguan). Temuan pertama `js/xss-through-dom` (pratinjau foto anggota memakai URL ketikan admin) diperbaiki dengan `safeImageSrc()` di `src/utils/urlUtils.ts`.
  - **Master checklist Fase 4 (#88–#94)** ditambahkan ke runner (`e2e/cases/fase4.mjs`): share WhatsApp galeri/acara/formulir, catatan per isian, privasi, DB kosong, CSP/header. 4 matriks 28/28 Pass (run 2026-12-03T11-38-51); Sheet diperbarui.
  - **Rantai kudos ponsel diulang 4 Des 02.05 WIB** (#70, #71, #84, #30, #32, mobile light/dark, admin nyata, backup MANUAL-2026-12-03_190359 dulu): 10/10 Pass, baris uji dibersihkan, jumlah data identik. **Master checklist final: 376 kasus = 372 Pass, 0 Fail, 0 Manual, 4 N/A (100%).**
  - README & CLAUDE.md baru ✅ 3 Des (`c257a23`). Rantai kudos ponsel sudah diulang 4 Des (lulus).

---

## 8. Catatan operasional

- **SQL di produksi** (butuh `SUPABASE_MGMT_TOKEN`):
  ```bash
  TOKEN=$(grep '^SUPABASE_MGMT_TOKEN=' .env | cut -d= -f2)
  curl -s -X POST "https://api.supabase.com/v1/projects/xarcxbfgeoetyhpqsick/database/query" \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d '{"query":"select 1"}'
  ```
- **Backup:** `gh workflow run daily-backup.yml` (manual), `gh run list` (status). Harian otomatis 02.00 WIB.
- **Uji UI di laptop kantor:** `*.netlify.app` dan `claude.ai` diblokir browser kantor (MDM) → uji ke `http://localhost:5173` (`npm run dev`), matikan dev server setelahnya (Zero Background Task). Gambar desain untuk pemilik ditampilkan sebagai PNG lokal, bukan Artifact.

**Keamanan 4 Des (OK pemilik):** (1) Policy "Public read members" membuka semua kolom ke anon, termasuk `members.whatsapp` (30 baris, padahal formulir admin menyebutnya "hanya terlihat oleh admin"). Klien kini meminta kolom publik saja bila tidak login (`MEMBER_PUBLIC_COLUMNS`, cache localStorage tanpa whatsapp) — deploy `index-CgadJuTm.js` dulu, lalu migrasi `20261204030000_members_whatsapp_admin_only.sql` (REVOKE SELECT tabel dari anon + GRANT SELECT per kolom tanpa whatsapp). Backup `MANUAL-2026-12-03_220050` terverifikasi; dry-run di produksi; sesudahnya members tetap 30, anon `select=whatsapp` → 401, admin tetap membaca. RLS 140/140, ui-organization 15, ui-smoke 15. Bapekkris diperbaiki dengan cara sama. (2) Riwayat Git ditulis ulang (git filter-repo): 25 nomor HP asli dari seed/initialData lama, satu email kerja rekan, dan email login pemilik diganti; email hostname laptop kantor di metadata commit dipetakan ke identitas utama. Backup bundle + draf permintaan purge GitHub Support di folder privat `AI Project/others/cnt-backup/`.

