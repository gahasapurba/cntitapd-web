-- Fase 4C-4 (disetujui pemilik 3 Des 2026): check-in QR di lokasi acara + e-sertifikat.
-- Aditif & idempoten.
--   * submissions.checked_in_at / event_rsvps.checked_in_at: waktu peserta hadir (null = belum).
--     Siapa yang melakukan check-in tercatat di admin_activity_log (4C-3), jadi tidak ada kolom "oleh".
--   * events.certificate_enabled (default mati) + nama & jabatan penanda tangan sertifikat.
--   * check_in_registration(): admin acara memindai QR (ID pendaftaran sub-… / rsvp-…) atau mengetik ID /
--     nilai kolom indeks pencarian / NIP. Atomik & idempoten ('checked_in' | 'already' | 'not_found').
--   * undo_check_in(): membatalkan salah pindai.
--   * get_certificate(): publik, berdasarkan ID pendaftaran (UUID acak = kunci). Data sertifikat (nama dll.)
--     hanya dikembalikan bila peserta sudah check-in DAN sertifikat acara diaktifkan; dipakai juga untuk
--     halaman verifikasi sertifikat.
-- Tautan formulir → acara: kolom forms.event_id, atau format lama fields[0]._eventId / _isEventConnected.

ALTER TABLE public.submissions ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;
ALTER TABLE public.event_rsvps ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;
ALTER TABLE public.events
    ADD COLUMN IF NOT EXISTS certificate_enabled BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS certificate_signer_name TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS certificate_signer_title TEXT NOT NULL DEFAULT '';

-- Acara yang terhubung ke formulir (kolom baru atau format lama di pertanyaan pertama)
CREATE OR REPLACE FUNCTION public.form_event_id(p_form public.forms)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN coalesce(p_form.is_event_connected, false) OR coalesce((p_form.fields->0->>'_isEventConnected')::BOOLEAN, false)
        THEN coalesce(nullif(p_form.event_id, ''), nullif(p_form.fields->0->>'_eventId', ''))
    END;
$$;

-- Nama peserta dari isian: kolom berlabel nama/name, selain itu kolom pertama yang bukan berkas
CREATE OR REPLACE FUNCTION public.submission_participant_name(p_form public.forms, p_data JSONB)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
    SELECT coalesce(nullif(btrim(p_data->>(
        SELECT fld->>'id' FROM jsonb_array_elements(p_form.fields) WITH ORDINALITY AS t(fld, ord)
        WHERE coalesce(fld->>'type', '') <> 'file'
        ORDER BY (coalesce(fld->>'label', '') ~* '(nama|name)') DESC, ord
        LIMIT 1
    )), ''), 'Peserta');
$$;

CREATE OR REPLACE FUNCTION public.check_in_registration(p_event_id TEXT, p_code TEXT)
RETURNS TABLE (status TEXT, kind TEXT, registration_id TEXT, checked_in_at TIMESTAMPTZ)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
    v_code TEXT := btrim(coalesce(p_code, ''));
    v_code_lower TEXT := lower(btrim(coalesce(p_code, '')));
    v_digits TEXT := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
    v_id TEXT;
    v_checked TIMESTAMPTZ;
BEGIN
    IF NOT public.can_manage_event(p_event_id) THEN
        RAISE EXCEPTION 'NOT_AUTHORIZED';
    END IF;
    IF char_length(v_code) < 3 THEN
        RETURN QUERY SELECT 'not_found'::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ;
        RETURN;
    END IF;

    -- 1. RSVP langsung ke acara ini
    SELECT r.id, r.checked_in_at INTO v_id, v_checked
    FROM public.event_rsvps r
    WHERE r.event_id = p_event_id AND lower(r.id) = v_code_lower
    FOR UPDATE;
    IF FOUND THEN
        IF v_checked IS NOT NULL THEN
            RETURN QUERY SELECT 'already'::TEXT, 'rsvp'::TEXT, v_id, v_checked;
            RETURN;
        END IF;
        UPDATE public.event_rsvps SET checked_in_at = now(), updated_at = now()
        WHERE id = v_id RETURNING event_rsvps.checked_in_at INTO v_checked;
        RETURN QUERY SELECT 'checked_in'::TEXT, 'rsvp'::TEXT, v_id, v_checked;
        RETURN;
    END IF;

    -- 2. Pendaftaran lewat formulir yang terhubung ke acara: cocok ID, kolom indeks pencarian, atau NIP
    SELECT s.id, s.checked_in_at INTO v_id, v_checked
    FROM public.submissions s
    JOIN public.forms f ON f.id = s.form_id
    WHERE public.form_event_id(f) = p_event_id
      AND s.status NOT IN ('Rejected', 'Ditolak')
      AND (
        lower(s.id) = v_code_lower
        OR EXISTS (
            SELECT 1 FROM jsonb_array_elements(f.fields) fld
            WHERE (fld->>'isSearchIndex' = 'true' OR coalesce(fld->>'label', '') ~* '(\mnip\M|nomor induk)')
              AND (
                lower(btrim(s.data->>(fld->>'id'))) = v_code_lower
                OR (char_length(v_digits) >= 4 AND regexp_replace(s.data->>(fld->>'id'), '\D', '', 'g') = v_digits)
              )
        )
      )
    ORDER BY s.created_at
    LIMIT 1
    FOR UPDATE OF s;
    IF FOUND THEN
        IF v_checked IS NOT NULL THEN
            RETURN QUERY SELECT 'already'::TEXT, 'submission'::TEXT, v_id, v_checked;
            RETURN;
        END IF;
        UPDATE public.submissions SET checked_in_at = now(), updated_at = now()
        WHERE id = v_id RETURNING submissions.checked_in_at INTO v_checked;
        RETURN QUERY SELECT 'checked_in'::TEXT, 'submission'::TEXT, v_id, v_checked;
        RETURN;
    END IF;

    RETURN QUERY SELECT 'not_found'::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ;
END;
$$;

CREATE OR REPLACE FUNCTION public.undo_check_in(p_event_id TEXT, p_registration_id TEXT)
RETURNS VOID LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
BEGIN
    IF NOT public.can_manage_event(p_event_id) THEN
        RAISE EXCEPTION 'NOT_AUTHORIZED';
    END IF;
    UPDATE public.event_rsvps SET checked_in_at = NULL, updated_at = now()
    WHERE id = p_registration_id AND event_id = p_event_id AND checked_in_at IS NOT NULL;
    UPDATE public.submissions s SET checked_in_at = NULL, updated_at = now()
    FROM public.forms f
    WHERE s.id = p_registration_id AND f.id = s.form_id AND public.form_event_id(f) = p_event_id AND s.checked_in_at IS NOT NULL;
END;
$$;

-- status: 'issued' | 'not_checked_in' | 'not_enabled' | (tanpa baris = ID tidak dikenal)
CREATE OR REPLACE FUNCTION public.get_certificate(p_registration_id TEXT)
RETURNS TABLE (
    status TEXT, registration_id TEXT, participant_name TEXT, event_id TEXT, event_title TEXT, event_start TEXT, event_end TEXT,
    event_location TEXT, checked_in_at TIMESTAMPTZ, signer_name TEXT, signer_title TEXT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
    v_id TEXT := btrim(coalesce(p_registration_id, ''));
    v_event public.events%ROWTYPE;
    v_event_id TEXT;
    v_name TEXT;
    v_checked TIMESTAMPTZ;
BEGIN
    IF char_length(v_id) NOT BETWEEN 8 AND 80 THEN
        RETURN;
    END IF;
    IF v_id LIKE 'rsvp-%' THEN
        SELECT r.event_id, r.attendee_name, r.checked_in_at INTO v_event_id, v_name, v_checked
        FROM public.event_rsvps r WHERE r.id = v_id;
    ELSE
        SELECT public.form_event_id(f), public.submission_participant_name(f, s.data), s.checked_in_at INTO v_event_id, v_name, v_checked
        FROM public.submissions s JOIN public.forms f ON f.id = s.form_id
        WHERE s.id = v_id AND s.status NOT IN ('Rejected', 'Ditolak');
    END IF;
    IF v_event_id IS NULL THEN
        RETURN;
    END IF;
    SELECT * INTO v_event FROM public.events WHERE id = v_event_id;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    IF NOT v_event.certificate_enabled THEN
        RETURN QUERY SELECT 'not_enabled'::TEXT, v_id, NULL::TEXT, v_event.id, v_event.title, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TEXT, NULL::TEXT;
    ELSIF v_checked IS NULL THEN
        RETURN QUERY SELECT 'not_checked_in'::TEXT, v_id, NULL::TEXT, v_event.id, v_event.title, NULL::TEXT, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::TEXT, NULL::TEXT;
    ELSE
        RETURN QUERY SELECT 'issued'::TEXT, v_id, btrim(v_name), v_event.id, v_event.title, v_event.start_date, v_event.end_date,
            coalesce(v_event.location, ''), v_checked, v_event.certificate_signer_name, v_event.certificate_signer_title;
    END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.form_event_id(public.forms) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submission_participant_name(public.forms, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.check_in_registration(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.undo_check_in(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_certificate(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.form_event_id(public.forms) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submission_participant_name(public.forms, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.check_in_registration(TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.undo_check_in(TEXT, TEXT) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_certificate(TEXT) TO anon, authenticated, service_role;

-- Rollback manual (bila diperlukan): DROP FUNCTION get_certificate(TEXT), undo_check_in(TEXT, TEXT),
-- check_in_registration(TEXT, TEXT), submission_participant_name(forms, JSONB), form_event_id(forms);
-- kolom baru boleh dibiarkan (tidak dibaca kode lama).
