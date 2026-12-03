# e2e — runner master checklist

Menjalankan skenario master checklist (87 baris, lihat `checklist.mjs`) di empat matriks dan menyimpan hasil per baris × matriks.

| Matriks | id | Viewport | Tema |
|---|---|---|---|
| Web Light | `web-light` | 1366×900 | terang |
| Web Dark | `web-dark` | 1366×900 | gelap |
| Mobile Light | `mobile-light` | 440×956 @3x (iPhone 17 Pro Max, UA iPhone) | terang |
| Mobile Dark | `mobile-dark` | 440×956 @3x | gelap |

## Persiapan

```bash
npm i --no-save puppeteer-core axe-core sharp   # alat uji, tidak masuk package.json
export CHROME_PATH=".../Google Chrome for Testing"   # atau Chrome biasa
```

`.env` (di-ignore git) dibaca untuk tiga hal:

- `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` untuk bacaan publik;
- `E2E_ADMIN_EMAIL` dan `E2E_ADMIN_PASSWORD` untuk login super admin pada skenario portal (1–36, 81–87);
- `SUPABASE_MGMT_TOKEN`, hanya untuk menghitung baris dan membersihkan data uji.

Isi rahasia tidak pernah dicetak. Tanpa kredensial admin, skenario portal berstatus `Pending`.

## Menjalankan

```bash
node e2e/run.mjs                                   # semua skenario, 4 matriks, ke produksi
node e2e/run.mjs --base local --matrix web-light   # build lokal (Vite port 5200)
node e2e/run.mjs --cases 37-80,85 --matrix mobile-dark
node e2e/run.mjs --writes                          # izinkan skenario yang menulis (lihat di bawah)
node e2e/run.mjs --headed                          # tampilkan browser
```

Status per baris adalah `Pass`, `Fail`, `N/A`, `Manual` atau `Pending`. `Pending` berarti skenarionya belum diotomasi atau butuh `--writes`.

## Hasil

Semua isi `e2e/results/` di-ignore git.

- `e2e/results/latest.json` digabung antar-run (kunci `no|matrix`), jadi sebagian kasus bisa diulang tanpa menghapus yang lain.
- `e2e/results/<runId>/shots/<matrix>/` berisi tangkapan layar bukti dan halaman yang gagal.
- Unduhan (CSV/PDF/PNG) diperiksa saat run lalu dihapus.

## Audit visual

Setiap skenario memanggil `t.visual(page, …)` (`lib/visual.mjs`). Fungsi ini menandai tiga hal:

- halaman yang bisa digeser ke samping;
- elemen yang keluar dari layar, kecuali di dalam scroller horizontal atau elemen fixed;
- teks yang meluber dari kotaknya tanpa ellipsis, clamp atau scroll.

## Aturan keamanan penulisan (`--writes`)

Tanpa `--writes`, semua penulisan ke Supabase diblokir di jaringan dan dicatat. Skenario yang tetap mencoba menulis dianggap gagal.

Dengan `--writes` (pendekatan hibrida di produksi):

1. Backup dulu (`gh workflow run daily-backup.yml`) dan pastikan artefaknya bisa didekripsi.
2. Skenario hanya membuat baris berlabel `UJI OTOMATIS <waktu>` (`marker()` di `cases/public.mjs`).
3. Hapus hanya bila wadah terkecil berisi tepat satu item uji. Dialog konfirmasi hanya disetujui bila menyebut baris uji.
4. Aksi yang mengubah data nyata hanya diuji pada baris uji atau dengan penulisan yang dicegat. Aksi itu misalnya mengganti periode aktif, atau menghapus periode/divisi yang berisi data. Selain itu, kasusnya ditandai `Manual`.
5. Hitung baris tabel sebelum dan sesudah run. Jumlah data nyata tidak boleh berkurang.

## Menambah skenario

Tambahkan objek `{ no, needsWrites?, run: async (t) => … }` ke file di `cases/`. Isi `t`:

- `open(opts)`: halaman baru untuk matriks aktif, dengan `override` untuk mengganti bacaan REST di memori;
- `check(ok, pesan)`, `note(pesan)`, `visual(page, lokasi)`, `shot(page, nama)`;
- `shared`: data yang dibagi antar-skenario dalam satu matriks.

Fungsi `run` boleh mengembalikan `{ status: 'N/A' | 'Manual', note }`.
