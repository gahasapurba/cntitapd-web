-- Pilihan ketiga untuk absen otomatis per formulir (diminta & disetujui pemilik 18 Des 2026; sama di cnt-it-apd-web dan bapekkris-web):
--   * mati                      : auto_check_in = false
--   * hanya di hari acara       : auto_check_in = true (perilaku lama)
--   * kapan pun mendaftar       : auto_check_in = true DAN auto_check_in_anytime = true
-- Selebihnya submit_form sama dengan versi sebelumnya. Tidak mengubah data pendaftar yang sudah ada. Aditif & idempoten.

ALTER TABLE public.forms ADD COLUMN IF NOT EXISTS auto_check_in_anytime BOOLEAN NOT NULL DEFAULT false;

-- Target jumlah peserta yang hadir (angka, opsional), ditampilkan di statistik acara
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS attendance_target INTEGER;
ALTER TABLE public.events DROP CONSTRAINT IF EXISTS events_attendance_target_check;
ALTER TABLE public.events ADD CONSTRAINT events_attendance_target_check CHECK (attendance_target IS NULL OR attendance_target > 0);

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

    -- Auto check-in for the connected event: on the event day (WIB), or at any time when the form says so
    IF v_form.auto_check_in THEN
        v_event_id := public.form_event_id(v_form);
        IF v_event_id IS NOT NULL AND (v_form.auto_check_in_anytime OR public.is_event_day_wib(v_event_id)) THEN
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
