-- Fase 4C-2 (disetujui pemilik 3 Des 2026): moderasi kudos + rate limit di server.
-- Aditif & idempoten. Kudos lama tetap tayang (status default 'published').
--
-- Moderasi
--   * kudos.status: 'published' (tayang) | 'pending' (menunggu tinjauan) | 'hidden' (disembunyikan admin).
--   * page_settings 'kudos_moderation' = {"mode":"pre"} → kudos baru masuk 'pending' sampai disetujui;
--     tanpa baris itu / {"mode":"post"} → langsung tayang (perilaku lama), admin tetap bisa menyembunyikan.
--   * Pengunjung hanya bisa membaca kudos 'published'; admin membaca semuanya.
--   * Like hanya untuk kudos yang tayang.
-- Rate limit (dalam submit_kudos)
--   * Kunci klien = SHA-256 dari IP + tanggal WIB. IP mentah tidak pernah disimpan; kunci berganti tiap
--     hari dan baris log dihapus setelah 24 jam (minimisasi data, UU PDP).
--   * Per klien: maks 3 kudos / 10 menit dan 10 / hari. Seluruh situs: maks 60 / 10 menit.
--   * Kudos dengan penerima + pesan yang sama dalam 24 jam ditolak (DUPLICATE_KUDOS).

ALTER TABLE public.kudos
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published',
    ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kudos_status_check') THEN
        ALTER TABLE public.kudos ADD CONSTRAINT kudos_status_check CHECK (status IN ('published', 'pending', 'hidden'));
    END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_kudos_status ON public.kudos (status);

DROP POLICY IF EXISTS "Public read kudos" ON public.kudos;
CREATE POLICY "Public read kudos" ON public.kudos FOR SELECT USING (status = 'published' OR public.is_admin());

-- Log rate limit: privat (RLS aktif tanpa policy, tanpa grant untuk anon/authenticated)
CREATE TABLE IF NOT EXISTS public.kudos_rate_log (
    id BIGSERIAL PRIMARY KEY,
    client_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.kudos_rate_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.kudos_rate_log FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.kudos_rate_log_id_seq FROM anon, authenticated;
GRANT ALL ON public.kudos_rate_log TO service_role;
GRANT ALL ON SEQUENCE public.kudos_rate_log_id_seq TO service_role;
CREATE INDEX IF NOT EXISTS idx_kudos_rate_log_key_time ON public.kudos_rate_log (client_key, created_at);
CREATE INDEX IF NOT EXISTS idx_kudos_rate_log_time ON public.kudos_rate_log (created_at);

CREATE OR REPLACE FUNCTION public.submit_kudos(p_sender TEXT, p_recipient TEXT, p_category TEXT, p_message TEXT)
RETURNS TEXT LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_id TEXT := 'kd-' || gen_random_uuid()::TEXT;
    v_headers JSON;
    v_ip TEXT;
    v_key TEXT;
    v_mode TEXT;
BEGIN
    IF p_category IS NULL OR p_category NOT IN ('Amanah', 'Kompeten', 'Harmonis', 'Loyal', 'Adaptif', 'Kolaboratif') THEN
        RAISE EXCEPTION 'INVALID_CATEGORY';
    END IF;
    IF char_length(btrim(coalesce(p_recipient, ''))) NOT BETWEEN 1 AND 120
       OR char_length(btrim(coalesce(p_message, ''))) NOT BETWEEN 3 AND 1000
       OR char_length(coalesce(p_sender, '')) > 120 THEN
        RAISE EXCEPTION 'INVALID_PAYLOAD';
    END IF;

    BEGIN
        v_headers := nullif(current_setting('request.headers', true), '')::JSON;
    EXCEPTION WHEN others THEN
        v_headers := NULL;
    END;
    v_ip := coalesce(nullif(btrim(split_part(coalesce(v_headers->>'cf-connecting-ip', v_headers->>'x-forwarded-for', v_headers->>'x-real-ip', ''), ',', 1)), ''), 'unknown');
    v_key := encode(sha256(convert_to(v_ip || '|' || to_char(now() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD'), 'UTF8')), 'hex');

    -- Satu pengirim pada satu waktu, agar hitungan batas akurat (volume kudos kecil).
    PERFORM pg_advisory_xact_lock(hashtext('public.submit_kudos'));
    DELETE FROM public.kudos_rate_log WHERE created_at < now() - INTERVAL '1 day';

    -- Tanpa IP yang terbaca, semua pengunjung akan berbagi satu kunci; batas per klien dilewati agar
    -- mereka tidak saling memblokir, dan hanya batas seluruh situs yang berlaku.
    IF (v_ip <> 'unknown' AND (
            (SELECT count(*) FROM public.kudos_rate_log WHERE client_key = v_key AND created_at > now() - INTERVAL '10 minutes') >= 3
         OR (SELECT count(*) FROM public.kudos_rate_log WHERE client_key = v_key) >= 10))
       OR (SELECT count(*) FROM public.kudos_rate_log WHERE created_at > now() - INTERVAL '10 minutes') >= 60 THEN
        RAISE EXCEPTION 'RATE_LIMITED';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.kudos
        WHERE lower(btrim(recipient)) = lower(btrim(p_recipient))
          AND lower(btrim(message)) = lower(btrim(p_message))
          AND created_at > now() - INTERVAL '1 day'
    ) THEN
        RAISE EXCEPTION 'DUPLICATE_KUDOS';
    END IF;

    SELECT value->>'mode' INTO v_mode FROM public.page_settings WHERE key = 'kudos_moderation';

    INSERT INTO public.kudos (id, sender, recipient, category, message, likes, status)
    VALUES (v_id, coalesce(nullif(btrim(p_sender), ''), 'Anonim'), btrim(p_recipient), p_category, btrim(p_message), 1,
            CASE WHEN v_mode = 'pre' THEN 'pending' ELSE 'published' END);
    INSERT INTO public.kudos_rate_log (client_key) VALUES (v_key);

    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_kudos_like(p_kudos_id TEXT, p_device_id TEXT)
RETURNS TABLE(liked BOOLEAN, likes INTEGER) LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
    v_deleted INT;
BEGIN
    IF char_length(coalesce(p_device_id, '')) NOT BETWEEN 8 AND 64 THEN
        RAISE EXCEPTION 'INVALID_PAYLOAD';
    END IF;
    PERFORM 1 FROM public.kudos WHERE id = p_kudos_id AND status = 'published' FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'KUDOS_NOT_FOUND';
    END IF;

    DELETE FROM public.kudos_likes WHERE kudos_id = p_kudos_id AND device_id = p_device_id;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;

    IF v_deleted > 0 THEN
        UPDATE public.kudos SET likes = greatest(1, likes - 1), updated_at = now() WHERE id = p_kudos_id;
        RETURN QUERY SELECT false, k.likes FROM public.kudos k WHERE k.id = p_kudos_id;
    ELSE
        INSERT INTO public.kudos_likes (kudos_id, device_id) VALUES (p_kudos_id, p_device_id);
        UPDATE public.kudos SET likes = likes + 1, updated_at = now() WHERE id = p_kudos_id;
        RETURN QUERY SELECT true, k.likes FROM public.kudos k WHERE k.id = p_kudos_id;
    END IF;
END;
$$;

-- CREATE OR REPLACE mempertahankan grant yang ada; ditegaskan ulang agar berkas ini berdiri sendiri.
REVOKE ALL ON FUNCTION public.submit_kudos(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.toggle_kudos_like(TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_kudos(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.toggle_kudos_like(TEXT, TEXT) TO anon, authenticated, service_role;

-- Rollback manual (bila diperlukan): kembalikan policy "Public read kudos" ke USING (true), pulihkan
-- submit_kudos/toggle_kudos_like dari 20261127000000, lalu DROP TABLE public.kudos_rate_log; kolom
-- status/moderated_at boleh dibiarkan (tidak dibaca kode lama).
