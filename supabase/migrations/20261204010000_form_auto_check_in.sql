-- Opsi per formulir: kiriman di hari acara otomatis tercatat hadir (diminta pemilik 4 Des 2026).
-- Untuk acara yang pendaftarannya sekaligus absen di lokasi (peserta scan poster QR, isi, kirim):
-- panitia tidak perlu memindai QR pribadi peserta lagi.
--   * forms.auto_check_in (default mati, jadi formulir lama tidak berubah perilakunya).
--   * submit_form(): bila opsi aktif, formulir terhubung ke acara (form_event_id), dan tanggal hari ini (WIB)
--     berada di antara tanggal mulai & selesai acara, maka submissions.checked_in_at = now().
--     Di luar hari acara kiriman tetap tercatat sebagai pendaftaran biasa (check-in lewat QR seperti biasa).
--     Pengunjung tetap tidak bisa menulis checked_in_at sendiri; hanya fungsi ini yang menentukannya.
-- Isi submit_form selain itu sama persis dengan versi 20261127000000. Aditif & idempoten.

ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS auto_check_in BOOLEAN NOT NULL DEFAULT false;

-- Tanggal hari ini (WIB) berada di dalam rentang tanggal acara? (start_date/end_date disimpan 'YYYY-MM-DDTHH:MM' WIB)
CREATE OR REPLACE FUNCTION public.is_event_day_wib(p_event_id TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = public AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.id = p_event_id
          AND substring(e.start_date FROM '^\d{4}-\d{2}-\d{2}') IS NOT NULL
          AND (now() AT TIME ZONE 'Asia/Jakarta')::date
              BETWEEN substring(e.start_date FROM '^\d{4}-\d{2}-\d{2}')::date
                  AND coalesce(substring(e.end_date FROM '^\d{4}-\d{2}-\d{2}'), substring(e.start_date FROM '^\d{4}-\d{2}-\d{2}'))::date
    );
$$;
REVOKE ALL ON FUNCTION public.is_event_day_wib(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_event_day_wib(TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.submit_form(p_form_id TEXT, p_data JSONB, p_files JSONB DEFAULT '{}'::jsonb)
RETURNS TEXT LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_form public.forms%ROWTYPE;
    v_deadline TIMESTAMPTZ;
    v_count INT;
    v_field JSONB;
    v_value TEXT;
    v_id TEXT := 'sub-' || gen_random_uuid()::TEXT;
    v_event_id TEXT;
    v_checked_in TIMESTAMPTZ;
BEGIN
    IF p_data IS NULL OR jsonb_typeof(p_data) <> 'object' THEN
        RAISE EXCEPTION 'INVALID_PAYLOAD';
    END IF;
    IF octet_length(p_data::TEXT) > 50000 OR octet_length(coalesce(p_files, '{}'::jsonb)::TEXT) > 20000 THEN
        RAISE EXCEPTION 'PAYLOAD_TOO_LARGE';
    END IF;

    SELECT * INTO v_form FROM public.forms WHERE id = p_form_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'FORM_NOT_FOUND';
    END IF;
    IF v_form.is_open IS FALSE THEN
        RAISE EXCEPTION 'FORM_CLOSED';
    END IF;

    v_deadline := public.form_deadline_wib(v_form.deadline);
    IF v_deadline IS NOT NULL AND now() > v_deadline THEN
        RAISE EXCEPTION 'FORM_DEADLINE_PASSED';
    END IF;

    IF v_form.is_limited AND v_form.max_quota > 0 THEN
        SELECT count(*) INTO v_count
        FROM public.submissions
        WHERE form_id = p_form_id AND status NOT IN ('Rejected', 'Ditolak');
        IF v_count >= v_form.max_quota THEN
            RAISE EXCEPTION 'FORM_QUOTA_FULL';
        END IF;
    END IF;

    FOR v_field IN SELECT * FROM jsonb_array_elements(v_form.fields) LOOP
        IF v_field->>'isUnique' = 'true' THEN
            v_value := lower(btrim(p_data->>(v_field->>'id')));
            IF v_value IS NOT NULL AND v_value <> '' AND EXISTS (
                SELECT 1 FROM public.submissions s
                WHERE s.form_id = p_form_id AND lower(btrim(s.data->>(v_field->>'id'))) = v_value
            ) THEN
                RAISE EXCEPTION 'FORM_DUPLICATE:%', v_field->>'id';
            END IF;
        END IF;
    END LOOP;

    -- Auto check-in: only on the event day (WIB) of the connected event
    IF v_form.auto_check_in THEN
        v_event_id := public.form_event_id(v_form);
        IF v_event_id IS NOT NULL AND public.is_event_day_wib(v_event_id) THEN
            v_checked_in := now();
        END IF;
    END IF;

    INSERT INTO public.submissions (id, form_id, data, files, status, admin_notes, checked_in_at)
    VALUES (v_id, p_form_id, p_data, coalesce(p_files, '{}'::jsonb), 'Submitted', '', v_checked_in);

    RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_form(TEXT, JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_form(TEXT, JSONB, JSONB) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';
