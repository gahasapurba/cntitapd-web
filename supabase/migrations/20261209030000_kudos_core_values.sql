-- Motto baru Bank Mandiri (permintaan + OK pemilik 9 Des 2026): nilai kudos AKHLAK (6 nilai) diganti
-- Akrab, Kompak, Melesat. submit_kudos hanya menerima 3 nilai baru; kudos lama berkategori AKHLAK
-- dipindahkan ke 'Akrab' (keputusan pemilik; baris tidak dihapus, hanya kategorinya), dan default kolom
-- kudos.category diganti dari 'Kolaboratif' ke 'Akrab'. Idempoten.

CREATE OR REPLACE FUNCTION public.submit_kudos(p_sender TEXT, p_recipient TEXT, p_category TEXT, p_message TEXT)
RETURNS TEXT LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_id TEXT := 'kd-' || gen_random_uuid()::TEXT;
    v_headers JSON;
    v_ip TEXT;
    v_key TEXT;
    v_mode TEXT;
BEGIN
    IF p_category IS NULL OR p_category NOT IN ('Akrab', 'Kompak', 'Melesat') THEN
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

ALTER TABLE public.kudos ALTER COLUMN category SET DEFAULT 'Akrab';

UPDATE public.kudos SET category = 'Akrab'
WHERE category IN ('Amanah', 'Kompeten', 'Harmonis', 'Loyal', 'Adaptif', 'Kolaboratif');
