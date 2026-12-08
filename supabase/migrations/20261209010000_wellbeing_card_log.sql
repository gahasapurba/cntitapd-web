-- Catat pembuatan kartu Social Wellbeing di Log aktivitas — disetujui pemilik 9 Des 2026.
-- Kartu tetap dibuat seluruhnya di browser; yang dicatat hanya siapa (admin), jenis kartu, cara kirim
-- (diunduh/dibagikan), dan waktunya. Nama di kartu (almarhum/ah, pegawai, bayi, pasangan) TIDAK dikirim.
-- Log tetap tidak bisa ditulis langsung dari aplikasi: hanya lewat fungsi ini (SECURITY DEFINER).
-- Aditif & idempoten.

-- Aksi baru 'generate' (kartu dibuat) di samping insert/update/delete
ALTER TABLE public.admin_activity_log DROP CONSTRAINT IF EXISTS admin_activity_log_action_check;
ALTER TABLE public.admin_activity_log
    ADD CONSTRAINT admin_activity_log_action_check CHECK (action IN ('insert', 'update', 'delete', 'generate'));

CREATE OR REPLACE FUNCTION public.log_wellbeing_card(p_kind TEXT, p_channel TEXT DEFAULT 'download')
RETURNS VOID LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_label TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'NOT_AUTHORIZED';
    END IF;
    v_label := CASE p_kind
        WHEN 'condolence' THEN 'Ucapan duka cita'
        WHEN 'wedding' THEN 'Happy Wedding'
        WHEN 'baby' THEN 'New Baby Born'
        WHEN 'birthday' THEN 'Happy Birthday'
    END;
    IF v_label IS NULL OR p_channel IS NULL OR p_channel NOT IN ('download', 'share') THEN
        RAISE EXCEPTION 'INVALID_INPUT';
    END IF;
    v_label := v_label || CASE p_channel WHEN 'share' THEN ' · dibagikan' ELSE ' · diunduh' END;

    -- Ketukan berulang tidak membanjiri log: satu catatan per admin, jenis, dan cara kirim per menit
    IF EXISTS (
        SELECT 1 FROM public.admin_activity_log
        WHERE actor_id = v_uid AND table_name = 'wellbeing' AND label = v_label
          AND created_at > now() - INTERVAL '1 minute'
    ) THEN
        RETURN;
    END IF;

    INSERT INTO public.admin_activity_log (actor_id, actor_email, action, table_name, row_id, label, changed_fields)
    VALUES (v_uid, coalesce((SELECT email FROM public.admin_profiles WHERE user_id = v_uid), ''),
            'generate', 'wellbeing', p_kind, v_label, '{}');
END;
$$;
REVOKE ALL ON FUNCTION public.log_wellbeing_card(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_wellbeing_card(TEXT, TEXT) TO authenticated;
