-- Hapus kolom yang tidak pernah dibaca aplikasi maupun fungsi server (audit kolom 3 Des 2026, disetujui pemilik).
--   kudos / aspirasi / event_rsvps / lucky_draws.sort_order : daftar diurutkan per waktu (created_at / drawn_at)
--   members.color                                           : salinan warna divisi; tampilan memakai warna divisi
-- Klien berhenti menulis/membaca kolom ini sejak commit dd5429d (sudah live sebelum migrasi ini).
-- Backup lama tetap bisa dipulihkan: npm run verify:backup mengabaikan kolom yang sudah tidak ada.
-- Idempotent.
ALTER TABLE public.kudos DROP COLUMN IF EXISTS sort_order;
ALTER TABLE public.aspirasi DROP COLUMN IF EXISTS sort_order;
ALTER TABLE public.event_rsvps DROP COLUMN IF EXISTS sort_order;
ALTER TABLE public.lucky_draws DROP COLUMN IF EXISTS sort_order;
ALTER TABLE public.members DROP COLUMN IF EXISTS color;
