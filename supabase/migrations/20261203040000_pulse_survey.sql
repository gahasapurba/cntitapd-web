-- Fase 4C-5 (disetujui pemilik 3 Des 2026): pulse survey eNPS + dashboard.
-- Aditif & idempoten.
--   * pulse_surveys: survei yang dibuat super admin (judul, pertanyaan, buka/tutup, tenggat).
--     Pengunjung hanya melihat survei yang dibuka.
--   * pulse_responses: jawaban anonim (skor 0–10, komentar opsional, departemen opsional).
--     Tidak menyimpan nama, email, IP, atau ID perangkat mentah: respondent_key = SHA-256(survei + ID
--     perangkat acak dari browser) hanya untuk mencegah satu perangkat menjawab dua kali, dan kolom itu
--     tidak bisa dibaca dari klien (grant per kolom).
--   * submit_pulse(): satu-satunya jalan menulis jawaban (survei harus dibuka & belum lewat tenggat,
--     batas seluruh situs 300 jawaban / 10 menit). Tidak ada batas per IP: pegawai di jaringan kantor
--     berbagi IP yang sama.
--   * Hanya super admin yang membaca jawaban; dashboard menyembunyikan rincian departemen dengan < 5 jawaban.

CREATE TABLE IF NOT EXISTS public.pulse_surveys (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 140),
    question TEXT NOT NULL DEFAULT 'Seberapa besar kemungkinan Anda merekomendasikan Group IT Application Delivery sebagai tempat bekerja kepada rekan atau kerabat?'
        CHECK (char_length(btrim(question)) BETWEEN 10 AND 300),
    comment_prompt TEXT NOT NULL DEFAULT 'Apa alasan utama di balik skor Anda?' CHECK (char_length(comment_prompt) <= 200),
    is_open BOOLEAN NOT NULL DEFAULT false,
    closes_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pulse_responses (
    id BIGSERIAL PRIMARY KEY,
    survey_id TEXT NOT NULL REFERENCES public.pulse_surveys(id) ON DELETE CASCADE,
    score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 10),
    comment TEXT NOT NULL DEFAULT '' CHECK (char_length(comment) <= 1000),
    department_id TEXT REFERENCES public.departments(id) ON DELETE SET NULL,
    respondent_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (survey_id, respondent_key)
);
CREATE INDEX IF NOT EXISTS idx_pulse_responses_survey ON public.pulse_responses (survey_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pulse_responses_time ON public.pulse_responses (created_at);

ALTER TABLE public.pulse_surveys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pulse_responses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.pulse_surveys FROM anon, authenticated;
GRANT SELECT ON public.pulse_surveys TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.pulse_surveys TO authenticated;
GRANT ALL ON public.pulse_surveys TO service_role;

REVOKE ALL ON public.pulse_responses FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.pulse_responses_id_seq FROM anon, authenticated;
-- Per kolom: respondent_key tidak ikut
GRANT SELECT (id, survey_id, score, comment, department_id, created_at) ON public.pulse_responses TO authenticated;
GRANT ALL ON public.pulse_responses TO service_role;
GRANT ALL ON SEQUENCE public.pulse_responses_id_seq TO service_role;

DROP POLICY IF EXISTS "Public read open pulse surveys" ON public.pulse_surveys;
CREATE POLICY "Public read open pulse surveys" ON public.pulse_surveys FOR SELECT USING (is_open OR public.is_super_admin());
DROP POLICY IF EXISTS "Super admin insert pulse surveys" ON public.pulse_surveys;
CREATE POLICY "Super admin insert pulse surveys" ON public.pulse_surveys FOR INSERT TO authenticated WITH CHECK (public.is_super_admin());
DROP POLICY IF EXISTS "Super admin update pulse surveys" ON public.pulse_surveys;
CREATE POLICY "Super admin update pulse surveys" ON public.pulse_surveys FOR UPDATE TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
DROP POLICY IF EXISTS "Super admin delete pulse surveys" ON public.pulse_surveys;
CREATE POLICY "Super admin delete pulse surveys" ON public.pulse_surveys FOR DELETE TO authenticated USING (public.is_super_admin());

DROP POLICY IF EXISTS "Super admin read pulse responses" ON public.pulse_responses;
CREATE POLICY "Super admin read pulse responses" ON public.pulse_responses FOR SELECT TO authenticated USING (public.is_super_admin());

CREATE OR REPLACE FUNCTION public.submit_pulse(p_survey_id TEXT, p_score INT, p_comment TEXT, p_department_id TEXT, p_device_id TEXT)
RETURNS TEXT LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_survey public.pulse_surveys%ROWTYPE;
    v_key TEXT;
    v_dept TEXT := nullif(btrim(coalesce(p_department_id, '')), '');
    v_rows INT;
BEGIN
    IF p_score IS NULL OR p_score NOT BETWEEN 0 AND 10
       OR char_length(coalesce(p_device_id, '')) NOT BETWEEN 8 AND 64
       OR char_length(coalesce(p_comment, '')) > 1000 THEN
        RAISE EXCEPTION 'INVALID_PAYLOAD';
    END IF;
    SELECT * INTO v_survey FROM public.pulse_surveys WHERE id = p_survey_id;
    IF NOT FOUND OR NOT v_survey.is_open OR (v_survey.closes_at IS NOT NULL AND v_survey.closes_at <= now()) THEN
        RAISE EXCEPTION 'SURVEY_CLOSED';
    END IF;
    IF v_dept IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.departments WHERE id = v_dept) THEN
        v_dept := NULL;
    END IF;
    IF (SELECT count(*) FROM public.pulse_responses WHERE created_at > now() - INTERVAL '10 minutes') >= 300 THEN
        RAISE EXCEPTION 'RATE_LIMITED';
    END IF;

    v_key := encode(sha256(convert_to(p_survey_id || '|' || p_device_id, 'UTF8')), 'hex');
    INSERT INTO public.pulse_responses (survey_id, score, comment, department_id, respondent_key)
    VALUES (p_survey_id, p_score, btrim(coalesce(p_comment, '')), v_dept, v_key)
    ON CONFLICT (survey_id, respondent_key) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
        RAISE EXCEPTION 'ALREADY_RESPONDED';
    END IF;
    RETURN 'ok';
END;
$$;
REVOKE ALL ON FUNCTION public.submit_pulse(TEXT, INT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_pulse(TEXT, INT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- Perubahan survei oleh admin masuk log aktivitas (4C-3)
DROP TRIGGER IF EXISTS trg_admin_activity ON public.pulse_surveys;
CREATE TRIGGER trg_admin_activity AFTER INSERT OR UPDATE OR DELETE ON public.pulse_surveys FOR EACH ROW EXECUTE FUNCTION public.log_admin_activity();

-- Rollback manual (bila diperlukan): DROP FUNCTION public.submit_pulse(TEXT, INT, TEXT, TEXT, TEXT);
-- DROP TABLE public.pulse_responses; DROP TABLE public.pulse_surveys;
