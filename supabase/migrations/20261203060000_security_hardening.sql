-- ==============================================================================
-- PENGERASAN KEAMANAN (3 Des 2026, disetujui pemilik) — aditif, tidak mengubah/menghapus data.
--
-- 1. Cek Status pendaftaran (track_submissions) tidak lagi mengirim seluruh isi
--    formulir (NIP, WhatsApp, email, tautan lampiran) ke publik; cukup status,
--    catatan panitia, nama, dan satu keterangan singkat (unit/departemen/divisi/pilihan).
--    Sama dengan pengerasan Bapekkris 28 Nov 2026.
-- 2. Indeks untuk foreign key yang belum punya indeks (saran Supabase performance advisor).
-- Idempotent.
-- ==============================================================================

DROP FUNCTION IF EXISTS public.track_submissions(TEXT);
CREATE FUNCTION public.track_submissions(p_query TEXT)
RETURNS TABLE (id TEXT, form_id TEXT, status TEXT, admin_notes TEXT, participant_name TEXT, participant_detail TEXT, created_at TIMESTAMPTZ)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $fn$
#variable_conflict use_column
DECLARE
    q TEXT := lower(btrim(coalesce(p_query, '')));
    q_clean TEXT := regexp_replace(lower(btrim(coalesce(p_query, ''))), '\s+', '', 'g');
    q_digits TEXT := regexp_replace(coalesce(p_query, ''), '\D', '', 'g');
BEGIN
    IF char_length(q) < 3 THEN
        RETURN;
    END IF;
    RETURN QUERY
    SELECT
        s.id,
        s.form_id,
        s.status,
        s.admin_notes,
        coalesce(nullif(s.data->>nf.fid, ''), ''),
        coalesce(s.data->>df.fid, ''),
        s.created_at
    FROM public.submissions s
    JOIN public.forms f ON f.id = s.form_id
    LEFT JOIN LATERAL (
        SELECT fld->>'id' AS fid
        FROM jsonb_array_elements(f.fields) WITH ORDINALITY AS t(fld, ord)
        WHERE coalesce(fld->>'type', '') NOT IN ('file', 'email')
        ORDER BY (coalesce(fld->>'label', '') ~* '(nama|name|squad|tim)') DESC, ord
        LIMIT 1
    ) nf ON true
    LEFT JOIN LATERAL (
        -- Hanya kolom keterangan (unit/departemen/divisi/pilihan); tidak pernah NIP/WA/email
        SELECT fld->>'id' AS fid
        FROM jsonb_array_elements(f.fields) WITH ORDINALITY AS t(fld, ord)
        WHERE coalesce(fld->>'type', '') NOT IN ('file', 'email')
          AND (fld->>'id') IS DISTINCT FROM nf.fid
          AND coalesce(fld->>'label', '') ~* '(unit|department|departemen|dept|divisi|pilihan)'
        ORDER BY ord
        LIMIT 1
    ) df ON true
    WHERE f.requires_tracking IS NOT FALSE
      AND (
        lower(s.id) IN (q, q_clean)
        OR EXISTS (
            SELECT 1 FROM jsonb_array_elements(f.fields) fld
            WHERE fld->>'isSearchIndex' = 'true'
              AND (
                lower(btrim(s.data->>(fld->>'id'))) = q
                OR regexp_replace(lower(s.data->>(fld->>'id')), '\s+', '', 'g') = q_clean
                OR (char_length(q_digits) >= 4 AND regexp_replace(s.data->>(fld->>'id'), '\D', '', 'g') = q_digits)
              )
        )
      )
    ORDER BY s.created_at DESC
    LIMIT 20;
END;
$fn$;

-- Fungsi baru mewarisi EXECUTE untuk PUBLIC; cabut lalu beri eksplisit
REVOKE ALL ON FUNCTION public.track_submissions(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_submissions(TEXT) TO anon, authenticated, service_role;

-- 2. Indeks foreign key
CREATE INDEX IF NOT EXISTS idx_admin_profiles_division_id ON public.admin_profiles (division_id);
CREATE INDEX IF NOT EXISTS idx_divisions_tenure_id ON public.divisions (tenure_id);
CREATE INDEX IF NOT EXISTS idx_event_rsvps_department_id ON public.event_rsvps (department_id);
CREATE INDEX IF NOT EXISTS idx_events_division_id ON public.events (division_id);
CREATE INDEX IF NOT EXISTS idx_forms_event_id ON public.forms (event_id);
CREATE INDEX IF NOT EXISTS idx_galleries_division_id ON public.galleries (division_id);
CREATE INDEX IF NOT EXISTS idx_galleries_tenure_id ON public.galleries (tenure_id);
CREATE INDEX IF NOT EXISTS idx_lucky_draws_form_id ON public.lucky_draws (form_id);
CREATE INDEX IF NOT EXISTS idx_pulse_responses_department_id ON public.pulse_responses (department_id);
