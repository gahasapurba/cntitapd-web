-- Fase 4C-1 (disetujui pemilik 3 Des 2026): kecualikan pendaftar dari undian doorprize.
-- Aditif & idempoten: dua kolom baru di submissions dengan default yang membuat semua data lama
-- tetap ikut undian. Tidak ada policy baru: submissions sudah hanya bisa diubah admin
-- ("Admin manage submissions"), dan RPC publik (submit_form, track_submissions, …) tidak menyentuh
-- kolom ini.

ALTER TABLE public.submissions
    ADD COLUMN IF NOT EXISTS draw_excluded BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS draw_excluded_at TIMESTAMPTZ;

COMMENT ON COLUMN public.submissions.draw_excluded IS 'true = pendaftar tidak ikut diundi pada undian doorprize acara terkait';
COMMENT ON COLUMN public.submissions.draw_excluded_at IS 'Waktu pendaftar dikecualikan (null bila ikut undian)';

-- Rollback manual (hanya bila diperlukan; menghapus informasi pengecualian):
--   ALTER TABLE public.submissions DROP COLUMN IF EXISTS draw_excluded_at, DROP COLUMN IF EXISTS draw_excluded;
