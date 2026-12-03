-- USULAN (belum diterapkan; butuh OK pemilik): kategori aspirasi "Permintaan Data Pribadi" privat di sisi server.
-- Saat ini privasi kategori ini hanya dijaga klien (is_public=false dikirim oleh situs, papan publik menyaringnya).
-- Migrasi ini aditif: hanya CREATE OR REPLACE dua fungsi dengan tanda tangan yang sama; tidak ada data diubah/dihapus.
-- Terapkan sebagai supabase/migrations/<timestamp>_private_aspirasi_category.sql setelah disetujui.

CREATE OR REPLACE FUNCTION public.submit_aspirasi(p_sender TEXT, p_title TEXT, p_category TEXT, p_description TEXT, p_is_public BOOLEAN DEFAULT true)
RETURNS TEXT LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
    v_id TEXT := 'asp-' || gen_random_uuid()::TEXT;
    v_private BOOLEAN := btrim(coalesce(p_category, '')) = 'Permintaan Data Pribadi';
BEGIN
    IF char_length(btrim(coalesce(p_description, ''))) NOT BETWEEN 5 AND 3000
       OR char_length(coalesce(p_title, '')) > 200
       OR char_length(coalesce(p_category, '')) > 80
       OR char_length(coalesce(p_sender, '')) > 120 THEN
        RAISE EXCEPTION 'INVALID_PAYLOAD';
    END IF;

    INSERT INTO public.aspirasi (id, sender, title, category, description, status, admin_reply, is_public)
    VALUES (v_id, coalesce(nullif(btrim(p_sender), ''), 'Anonim'),
            coalesce(nullif(btrim(p_title), ''), left(btrim(p_description), 200)),
            coalesce(nullif(btrim(p_category), ''), 'Kegiatan & Event'),
            btrim(p_description), 'Menunggu Review', '',
            CASE WHEN v_private THEN false ELSE coalesce(p_is_public, true) END);

    RETURN v_id;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.get_public_aspirasi()
RETURNS TABLE (id TEXT, sender TEXT, title TEXT, category TEXT, description TEXT, status TEXT, admin_reply TEXT, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $fn$
    SELECT a.id, a.sender, a.title, a.category, a.description, a.status, a.admin_reply, a.created_at, a.updated_at
    FROM public.aspirasi a
    WHERE a.is_public IS NOT FALSE
      AND a.category IS DISTINCT FROM 'Permintaan Data Pribadi'
    ORDER BY a.created_at DESC
    LIMIT 200;
$fn$;
