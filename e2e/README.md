# e2e — runner master checklist

Menjalankan skenario master checklist (94 baris, lihat `checklist.mjs`; #88–94 = Fase 4: fitur baru & keamanan 3 Des) di empat matriks dan menyimpan hasil per baris × matriks.

| Matriks | id | Viewport | Tema |
|---|---|---|---|
| Web Light | `web-light` | 1366×900 | terang |
| Web Dark | `web-dark` | 1366×900 | gelap |
| Mobile Light | `mobile-light` | 440×956 @3x (iPhone 17 Pro Max, UA iPhone) | terang |
| Mobile Dark | `mobile-dark` | 440×956 @3x | gelap |

## Hemat egress Supabase

`lib/browser.mjs` memasang `scripts/ui/storageGuard.mjs`: foto/berkas storage produksi tidak diunduh, diganti JPEG abu-abu di browser. Tanpa ini, satu run 4 matriks (tiap halaman di konteks incognito baru, cache mati) mengunduh ribuan foto; pada 2–3 Des itu menghabiskan Cached Egress paket Free (7,8/5 GB). `REAL_PHOTOS=1` untuk mematikan pengaman (memakai kuota).

## Persiapan

```bash
npm i --no-save puppeteer-core axe-core sharp   # alat uji, tidak masuk package.json
export CHROME_PATH=".../Google Chrome for Testing"   # atau Chrome biasa
```

`.env` (di-ignore git) dibaca untuk tiga hal:

- `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` untuk bacaan publik;
- `E2E_ADMIN_EMAIL` dan `E2E_ADMIN_PASSWORD` untuk login super admin pada skenario portal (1–36, 81–87);
- `SUPABASE_MGMT_TOKEN`, hanya untuk menghitung baris dan membersihkan data uji.

Isi rahasia tidak pernah dicetak.

## Dua mode skenario portal

| Mode | Kapan | Perilaku |
|---|---|---|
| **palsu** (bawaan) | tanpa `E2E_ADMIN_*` atau tanpa `--writes` | Super admin palsu (`lib/admin.mjs`). Tabel publik dibaca sungguhan; tabel privat memakai fixture sintetis. **Semua penulisan dijawab di browser** dan disimpan di overlay memori yang dibaca lagi oleh halaman berikutnya dalam matriks yang sama, jadi alur tambah → daftar → edit → hapus berjalan utuh tanpa menyentuh database. |
| **nyata** | `E2E_ADMIN_*` di `.env` **dan** `--writes` | Login sungguhan; skenario menulis baris `UJI OTOMATIS` ke produksi lalu menghapusnya sendiri. |

Data uji portal ditempel ke **periode uji** buatan #3 (non-aktif), sehingga tidak tampil di situs publik. Pengecualiannya acara RSVP #18: acara ini publik di periode arsip agar #57 bisa mendaftar.

Aksi yang mengubah data nyata **selalu** memakai halaman mode palsu, bahkan di run nyata. Aksi itu adalah:

- mengganti periode aktif (#6);
- memulihkan backup (#33).

Skenario `realOnly` (#27, #81–84) memeriksa sinkronisasi kiriman publik ke portal. Skenario ini hanya berjalan di mode nyata; di mode palsu statusnya `Pending`.

## Menjalankan

```bash
node e2e/run.mjs                                   # semua skenario, 4 matriks, ke produksi
node e2e/run.mjs --base local --matrix web-light   # build lokal (Vite port 5200)
node e2e/run.mjs --cases 37-80,85 --matrix mobile-dark
node e2e/run.mjs --writes                          # izinkan skenario yang menulis (lihat di bawah)
node e2e/run.mjs --headed                          # tampilkan browser
```

Status per baris adalah `Pass`, `Fail`, `N/A`, `Manual` atau `Pending`. `Pending` berarti skenarionya butuh `--writes` atau login nyata.

Urutan jalan mengikuti ketergantungan data (`RUN_ORDER` di `run.mjs`), sementara hasil tetap dilaporkan per baris checklist. Contohnya:

- #18 membuat acara → #57 mendaftar RSVP → #81/#82 memeriksanya di portal;
- #24 membuat formulir → #79 mengisinya → #83/#27 memeriksanya;
- #86 membongkar periode uji lewat UI di urutan terakhir.

Jadi jalankan **1–87 sekaligus** (bukan kasus portal satu per satu) agar data bersama tersedia.

## Hasil

Semua isi `e2e/results/` di-ignore git.

- `e2e/results/latest.json` digabung antar-run (kunci `no|matrix`), jadi sebagian kasus bisa diulang tanpa menghapus yang lain.
- `e2e/results/<runId>/shots/<matrix>/` berisi tangkapan layar bukti dan halaman yang gagal.
- Unduhan (CSV/PDF/PNG/JSON) diperiksa saat run lalu dihapus.
- `node e2e/report.mjs` menyusun `e2e/results/hasil-uji.json` (baris × 4 matriks + catatan) untuk sheet "Hasil Uji".

## Audit visual

Setiap skenario memanggil `t.visual(page, …)` (`lib/visual.mjs`). Fungsi ini menandai tiga hal:

- halaman yang bisa digeser ke samping;
- elemen yang keluar dari layar, kecuali di dalam scroller horizontal atau elemen fixed;
- teks yang meluber dari kotaknya tanpa ellipsis, clamp atau scroll;
- id ganda, yang merusak tautan label dan atribut aria.

## Aturan keamanan penulisan (`--writes`)

Tanpa `--writes`, semua penulisan ke Supabase diblokir di jaringan dan dicatat. Skenario yang tetap mencoba menulis dianggap gagal.

Dengan `--writes` (pendekatan hibrida di produksi):

1. Backup dulu (`gh workflow run daily-backup.yml`) dan pastikan artefaknya bisa didekripsi.
2. Skenario hanya membuat baris berlabel `UJI OTOMATIS <waktu>` (`marker()` di `cases/public.mjs`).
3. Hapus hanya bila wadah terkecil berisi tepat satu item uji. Dialog konfirmasi hanya disetujui bila menyebut baris uji.
4. Aksi yang mengubah data nyata hanya diuji pada baris uji atau dengan penulisan yang dicegat. Aksi itu misalnya mengganti periode aktif, atau menghapus periode/divisi yang berisi data. Selain itu, kasusnya ditandai `Manual`.
5. Hitung baris tabel sebelum dan sesudah run. Jumlah data nyata tidak boleh berkurang.
6. Setelah run, jalankan `node e2e/cleanup.mjs` (dry-run: hitung baris `UJI OTOMATIS`). Bila ada sisa karena kasus gagal di tengah, jalankan `node e2e/cleanup.mjs --apply` untuk menghapus tepat baris itu dalam satu transaksi.

## Menambah skenario

Tambahkan objek `{ no, needsWrites?, admin?, realOnly?, run: async (t) => … }` ke file di `cases/`:

- `public.mjs` untuk situs publik;
- `admin.mjs` dan `admin2.mjs` untuk portal;
- `closing.mjs` untuk 81–87;
- `fase4.mjs` untuk 88–94 (share WhatsApp, catatan per isian, privasi, DB kosong, CSP/header). Semuanya hanya-baca: share & wa.me dipalsukan, admin memakai sesi palsu.

Helper portal ada di `cases/adminKit.mjs`. Isi `t`:

- `open(opts)`: halaman baru untuk matriks aktif, dengan `override` untuk mengganti bacaan REST di memori;
- `openAdmin(opts)`: halaman portal yang sudah masuk (`{ signedIn: false }` untuk halaman login; `{ mode: 'fake' }` untuk memaksa mode palsu; `{ seed: { tabel: [baris] } }` untuk baris palsu tambahan);
- `mode`: `'fake'` atau `'real'`;
- `check(ok, pesan)`, `note(pesan)`, `visual(page, lokasi)`, `shot(page, nama)`;
- `shared`: data yang dibagi antar-skenario dalam satu matriks.

Fungsi `run` boleh mengembalikan `{ status: 'N/A' | 'Manual', note }`.
