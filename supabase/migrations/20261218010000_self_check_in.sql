-- Absen mandiri per acara (disetujui pemilik 18 Des 2026, perilaku sama di cnt-it-apd-web & bapekkris-web).
-- Panitia memasang satu QR di lokasi; peserta yang SUDAH terdaftar memindainya lalu mengetik NIP / ID
-- pendaftaran (formulir) atau nama lengkap / ID (RSVP), dan tercatat hadir.
--   * event_self_check_in: kode rahasia per acara. Tidak disimpan di events karena tabel itu bisa dibaca publik;
--     tabel ini tidak bisa dibaca langsung oleh siapa pun, hanya lewat fungsi di bawah.
--   * manage_self_check_in(): admin acara melihat, menyalakan, mematikan, atau mengganti kode QR.
--   * self_check_in_info() & self_check_in(): publik, butuh kode QR; hanya mencatat pada hari acara (WIB).
--     Tidak pernah mengembalikan nama, NIP, atau ID pendaftaran.
-- Aditif & idempoten; tidak menyentuh data lama.

CREATE TABLE IF NOT EXISTS public.event_self_check_in (
    id TEXT PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE ON UPDATE CASCADE,
    token TEXT NOT NULL UNIQUE CHECK (char_length(token) BETWEEN 24 AND 64),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.event_self_check_in IS 'Kode QR absen mandiri per acara (id = events.id); hanya diakses lewat RPC';

ALTER TABLE public.event_self_check_in ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_self_check_in FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.event_self_check_in TO service_role;

DROP TRIGGER IF EXISTS trg_admin_activity ON public.event_self_check_in;
CREATE TRIGGER trg_admin_activity AFTER INSERT OR UPDATE OR DELETE ON public.event_self_check_in
    FOR EACH ROW EXECUTE FUNCTION public.log_admin_activity();

-- p_action: 'get' | 'on' | 'off' | 'rotate' (kode baru; QR lama langsung tidak berlaku)
CREATE OR REPLACE FUNCTION public.manage_self_check_in(p_event_id TEXT, p_action TEXT DEFAULT 'get')
RETURNS TABLE (token TEXT, is_active BOOLEAN)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
    v_new TEXT := replace(gen_random_uuid()::TEXT, '-', '');
BEGIN
    IF NOT public.can_manage_event(p_event_id) THEN
        RAISE EXCEPTION 'NOT_AUTHORIZED';
    END IF;
    IF p_action = 'on' THEN
        INSERT INTO public.event_self_check_in AS c (id, token) VALUES (p_event_id, v_new)
        ON CONFLICT (id) DO UPDATE SET is_active = true, updated_at = now() WHERE NOT c.is_active;
    ELSIF p_action = 'off' THEN
        UPDATE public.event_self_check_in c SET is_active = false, updated_at = now() WHERE c.id = p_event_id AND c.is_active;
    ELSIF p_action = 'rotate' THEN
        UPDATE public.event_self_check_in c SET token = v_new, updated_at = now() WHERE c.id = p_event_id;
    ELSIF p_action IS DISTINCT FROM 'get' THEN
        RAISE EXCEPTION 'INVALID_PAYLOAD';
    END IF;
    RETURN QUERY SELECT c.token, c.is_active FROM public.event_self_check_in c WHERE c.id = p_event_id;
END;
$$;

-- state: 'open' | 'upcoming' | 'ended' | 'closed'; mode: 'form' | 'rsvp'. Tanpa baris = kode tidak dikenal.
-- key_labels = pertanyaan formulir yang jawabannya bisa dipakai untuk absen (mis. NIP).
CREATE OR REPLACE FUNCTION public.self_check_in_info(p_token TEXT)
RETURNS TABLE (event_title TEXT, event_start TEXT, event_end TEXT, event_location TEXT, state TEXT, mode TEXT, key_labels TEXT[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT e.title, e.start_date, e.end_date, coalesce(e.location, ''),
        CASE
            WHEN NOT c.is_active THEN 'closed'
            WHEN public.is_event_day_wib(e.id) THEN 'open'
            WHEN substring(e.start_date FROM '^\d{4}-\d{2}-\d{2}')::date > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN 'upcoming'
            WHEN substring(e.start_date FROM '^\d{4}-\d{2}-\d{2}') IS NULL THEN 'closed'
            ELSE 'ended'
        END,
        CASE WHEN EXISTS (SELECT 1 FROM public.forms f WHERE public.form_event_id(f) = e.id) THEN 'form' ELSE 'rsvp' END,
        coalesce((
            SELECT array_agg(DISTINCT fld->>'label')
            FROM public.forms f, jsonb_array_elements(f.fields) fld
            WHERE public.form_event_id(f) = e.id
              AND (fld->>'isSearchIndex' = 'true' OR coalesce(fld->>'label', '') ~* '(\mnip\M|nomor induk)')
              AND coalesce(fld->>'label', '') <> ''
        ), '{}')
    FROM public.event_self_check_in c
    JOIN public.events e ON e.id = c.id
    WHERE c.token = btrim(coalesce(p_token, ''));
$$;

-- status: 'checked_in' | 'already' | 'not_found' | 'ambiguous' (nama RSVP yang sama lebih dari satu)
CREATE OR REPLACE FUNCTION public.self_check_in(p_token TEXT, p_code TEXT)
RETURNS TABLE (status TEXT, checked_in_at TIMESTAMPTZ)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
    v_event_id TEXT;
    v_active BOOLEAN;
    v_code TEXT := lower(regexp_replace(btrim(coalesce(p_code, '')), '\s+', ' ', 'g'));
    v_digits TEXT := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
    v_id TEXT;
    v_checked TIMESTAMPTZ;
    v_matches INT;
BEGIN
    SELECT c.id, c.is_active INTO v_event_id, v_active
    FROM public.event_self_check_in c WHERE c.token = btrim(coalesce(p_token, ''));
    IF NOT FOUND THEN
        RAISE EXCEPTION 'SELF_CHECK_IN_INVALID';
    END IF;
    IF NOT v_active THEN
        RAISE EXCEPTION 'SELF_CHECK_IN_CLOSED';
    END IF;
    IF NOT public.is_event_day_wib(v_event_id) THEN
        RAISE EXCEPTION 'SELF_CHECK_IN_NOT_TODAY';
    END IF;
    IF char_length(v_code) > 120 THEN
        RAISE EXCEPTION 'INVALID_PAYLOAD';
    END IF;
    IF char_length(v_code) < 3 THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::TIMESTAMPTZ;
        RETURN;
    END IF;

    -- 1. RSVP dengan ID
    SELECT r.id, r.checked_in_at INTO v_id, v_checked
    FROM public.event_rsvps r
    WHERE r.event_id = v_event_id AND lower(r.id) = v_code
    FOR UPDATE;

    -- 2. RSVP dengan nama lengkap, hanya bila acara tidak memakai formulir
    IF v_id IS NULL AND NOT EXISTS (SELECT 1 FROM public.forms f WHERE public.form_event_id(f) = v_event_id) THEN
        SELECT count(*) INTO v_matches FROM public.event_rsvps r
        WHERE r.event_id = v_event_id AND lower(regexp_replace(btrim(r.attendee_name), '\s+', ' ', 'g')) = v_code;
        IF v_matches > 1 THEN
            RETURN QUERY SELECT 'ambiguous'::TEXT, NULL::TIMESTAMPTZ;
            RETURN;
        END IF;
        SELECT r.id, r.checked_in_at INTO v_id, v_checked
        FROM public.event_rsvps r
        WHERE r.event_id = v_event_id AND lower(regexp_replace(btrim(r.attendee_name), '\s+', ' ', 'g')) = v_code
        FOR UPDATE;
    END IF;
    IF v_id IS NOT NULL THEN
        IF v_checked IS NOT NULL THEN
            RETURN QUERY SELECT 'already'::TEXT, v_checked;
            RETURN;
        END IF;
        UPDATE public.event_rsvps SET checked_in_at = now(), updated_at = now()
        WHERE id = v_id RETURNING event_rsvps.checked_in_at INTO v_checked;
        RETURN QUERY SELECT 'checked_in'::TEXT, v_checked;
        RETURN;
    END IF;

    -- 3. Pendaftaran formulir: ID, kolom indeks pencarian, atau NIP (aturan sama dengan check_in_registration)
    SELECT s.id, s.checked_in_at INTO v_id, v_checked
    FROM public.submissions s
    JOIN public.forms f ON f.id = s.form_id
    WHERE public.form_event_id(f) = v_event_id
      AND s.status NOT IN ('Rejected', 'Ditolak')
      AND (
        lower(s.id) = v_code
        OR EXISTS (
            SELECT 1 FROM jsonb_array_elements(f.fields) fld
            WHERE (fld->>'isSearchIndex' = 'true' OR coalesce(fld->>'label', '') ~* '(\mnip\M|nomor induk)')
              AND (
                lower(regexp_replace(btrim(s.data->>(fld->>'id')), '\s+', ' ', 'g')) = v_code
                OR (char_length(v_digits) >= 4 AND regexp_replace(s.data->>(fld->>'id'), '\D', '', 'g') = v_digits)
              )
        )
      )
    ORDER BY s.created_at
    LIMIT 1
    FOR UPDATE OF s;
    IF v_id IS NULL THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::TIMESTAMPTZ;
        RETURN;
    END IF;
    IF v_checked IS NOT NULL THEN
        RETURN QUERY SELECT 'already'::TEXT, v_checked;
        RETURN;
    END IF;
    UPDATE public.submissions SET checked_in_at = now(), updated_at = now()
    WHERE id = v_id RETURNING submissions.checked_in_at INTO v_checked;
    RETURN QUERY SELECT 'checked_in'::TEXT, v_checked;
END;
$$;

REVOKE ALL ON FUNCTION public.manage_self_check_in(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.self_check_in_info(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.self_check_in(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.manage_self_check_in(TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.self_check_in_info(TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.self_check_in(TEXT, TEXT) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';

-- Rollback manual (bila diperlukan): DROP FUNCTION self_check_in(TEXT, TEXT), self_check_in_info(TEXT),
-- manage_self_check_in(TEXT, TEXT); DROP TABLE public.event_self_check_in;
