# Culture Network Team — Portal IT Application Delivery

Portal budaya kerja **Culture Network Team (CNT)**, Group IT Application Delivery, Direktorat IT Bank Mandiri. Isinya program, acara, pendaftaran kepengurusan dan kepanitiaan, struktur organisasi lintas periode, galeri, aset brand, apresiasi **Kudos AKHLAK**, dan aspirasi insan IT APD.

🌐 **Produksi:** [cntitapd.netlify.app](https://cntitapd.netlify.app) · 🔒 [Pemberitahuan privasi](https://cntitapd.netlify.app/#privasi)

Repo ini publik, tetapi **tidak berisi data peserta**. Data pribadi (NIP, email, WhatsApp, lampiran) hanya ada di database Supabase dan hanya bisa dibaca admin yang login.

---

## ✨ Fitur

**Untuk pengunjung**
- **Beranda & Organisasi:** visi-misi per periode, bagan pengurus, profil anggota, ekspor PDF.
- **Acara:** kalender, detail acara, RSVP, pengingat `.ics`, check-in QR, dan e-sertifikat.
- **Formulir pendaftaran:** formulir dinamis buatan admin (tenggat, kuota, isian unik, lampiran), kotak persetujuan privasi wajib, ID pendaftaran, dan pelacak status seleksi.
- **Galeri:** album dengan thumbnail terkompresi, lightbox, dan tautan dokumentasi luar.
- **Kudos AKHLAK:** apresiasi berdasarkan 6 nilai (Amanah, Kompeten, Harmonis, Loyal, Adaptif, Kolaboratif), AKHLAK Champion bulanan, dan kartu kudos PNG.
- **Aspirasi:** usulan dengan papan status dan balasan pengurus. Ada kategori privat untuk permintaan data pribadi (UU PDP).
- **FAQ, Aset brand, pulse survey (eNPS)** pasca-acara yang anonim.
- Tema terang/gelap, nyaman di ponsel, WCAG 2.1 AA (axe 0 pelanggaran).

**Untuk admin** (`/admin`)
- Peran **super admin** dan **admin divisi** (hanya mengelola divisinya).
- Kelola periode, divisi, jabatan, anggota, departemen, acara, RSVP, formulir, isian (status seleksi, catatan, ekspor CSV), galeri, aset, FAQ, kudos (moderasi), aspirasi, pulse survey, dan visibilitas halaman.
- Statistik pendaftaran, undian doorprize (dengan pengecualian peserta), dashboard dampak program, dan log aktivitas admin.

## 🔐 Keamanan & privasi

- Login **Supabase Auth**; tidak ada pendaftaran akun publik.
- **Row Level Security** di semua tabel. Pengunjung hanya membaca data publik. Kiriman publik (isian, RSVP, kudos, aspirasi, pulse) lewat fungsi RPC yang memvalidasi ukuran, tenggat, kuota, dan keunikan.
- **Rate limit server** untuk kudos dan pulse, memakai hash IP + tanggal yang terhapus setelah 24 jam (IP mentah tidak disimpan).
- **Backup harian terenkripsi** (AES-256 + PBKDF2) lewat GitHub Actions, disimpan 30 hari. Karena repo publik, hanya berkas terenkripsi yang diunggah.
- File yang dipakai lebih dari satu baris tidak ikut terhapus saat salah satunya dihapus.
- Anon key di kode memang publik oleh desain Supabase; keamanan data dijaga RLS.

## 🛠️ Teknologi

- **Frontend:** React 19, TypeScript (bertahap), Vite, Tailwind CSS v4 (token warna di `src/styles/tokens.css`), React Router, TanStack Query, react-hook-form + zod, Lucide.
- **Backend:** Supabase (PostgreSQL, Auth, Storage, RLS, RPC). Server di Singapura.
- **Hosting:** Netlify (auto-deploy dari `master`), edge function untuk pratinjau tautan.
- **Pengujian:** Vitest, uji RLS dengan PGlite, Puppeteer + axe-core, dan runner master checklist 4 matriks.

```text
src/
├── components/   # Halaman publik: home, organization, events, dynamic-form, gallery, kudos, aspirasi, faq, assets, pulse, privacy, certificate, registration-stats
├── admin/        # Portal admin: tabs/, modals/, impact/, activity/, validation/
├── ui/           # Kit komponen (Button, Card, Dialog, Notice, …)
├── lib/          # Klien Supabase, query, navigasi
├── utils/        # Tanggal WIB, kuota, URL storage, kompresi gambar, PDF/QR/sertifikat
└── styles/       # tokens.css (tema terang & gelap)
supabase/         # Migrasi (aditif) & uji RLS
e2e/              # Runner master checklist (87 skenario × 4 matriks)
scripts/          # Backup/restore, uji UI (scripts/ui/)
docs/             # HANDOFF (status & keputusan), desain, usulan
```

## 🚀 Menjalankan sendiri

1. **Supabase:** buat project, jalankan [`supabase_schema.sql`](supabase_schema.sql), lalu semua file di [`supabase/migrations/`](supabase/migrations) sesuai urutan nama. Opsional: [`supabase_seed.sql`](supabase_seed.sql) untuk data awal. Buat akun admin pertama di Auth, lalu tambahkan barisnya ke `admin_profiles` dengan peran `super_admin` lewat SQL editor (contoh di akhir migrasi `20261127000000_…`). Admin berikutnya dikelola dari portal.
2. **Konfigurasi:**
   ```bash
   cp .env.example .env   # isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
   npm install
   ```
3. **Jalankan & cek:**
   ```bash
   npm run dev        # http://localhost:5173
   npm run build      # tsc + vite build
   npm test           # Vitest
   npm run test:rls   # uji kebijakan RLS di PGlite
   ```
   Uji UI dan master checklist ada di [`scripts/ui/README.md`](scripts/ui/README.md) dan [`e2e/README.md`](e2e/README.md).

## 📄 Lisensi & kontak

Dibuat untuk kebutuhan internal Culture Network Team IT APD. Pertanyaan tentang data pribadi diajukan lewat halaman [Aspirasi](https://cntitapd.netlify.app/?kategori=data-pribadi#aspirasi) dengan kategori "Permintaan data pribadi".
