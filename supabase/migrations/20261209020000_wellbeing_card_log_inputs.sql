-- Log kartu Social Wellbeing: setiap unduhan/bagikan dicatat (tanpa penggabungan per menit) beserta
-- isian kartunya — diminta pemilik 9 Des 2026. Yang disimpan hanya isian teks yang tercetak di kartu
-- (nama, jenis kelamin, departemen, jabatan) di kolom new_data; foto tidak pernah dikirim.
-- Log hanya bisa dibaca super admin (RLS yang sudah ada) dan tetap hanya bisa ditulis lewat fungsi ini.
-- Aditif & idempoten: mengganti fungsi (versi 2 argumen dihapus agar PostgREST tidak ambigu);
-- klien lama yang memanggil tanpa p_inputs tetap berjalan.

DROP FUNCTION IF EXISTS public.log_wellbeing_card(TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.log_wellbeing_card(p_kind TEXT, p_channel TEXT DEFAULT 'download', p_inputs JSONB DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_label TEXT;
    v_in JSONB := CASE WHEN jsonb_typeof(p_inputs) = 'object' THEN p_inputs ELSE '{}'::jsonb END;
    v_data JSONB;
    v_name TEXT;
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

    -- Hanya kolom yang dikenal per jenis kartu; teks dirapikan dan dipotong 80 karakter (batas formulir)
    v_data := jsonb_strip_nulls(CASE p_kind
        WHEN 'condolence' THEN jsonb_build_object(
            'parent_name', public.wellbeing_log_text(v_in->>'parentName'),
            'parent_gender', CASE v_in->>'parentGender' WHEN 'L' THEN 'Ayahanda (laki-laki)' WHEN 'P' THEN 'Ibunda (perempuan)' END,
            'employee', public.wellbeing_log_text(v_in->>'employee'),
            'department', public.wellbeing_log_text(v_in->>'department'))
        WHEN 'wedding' THEN jsonb_build_object(
            'employee', public.wellbeing_log_text(v_in->>'employee'),
            'spouse', public.wellbeing_log_text(v_in->>'spouse'))
        WHEN 'baby' THEN jsonb_build_object(
            'baby_name', public.wellbeing_log_text(v_in->>'babyName'),
            'baby_gender', CASE v_in->>'babyGender' WHEN 'L' THEN 'Laki-laki' WHEN 'P' THEN 'Perempuan' END,
            'employee', public.wellbeing_log_text(v_in->>'employee'))
        ELSE jsonb_build_object(
            'position', CASE v_in->>'role' WHEN 'GH' THEN 'Group Head' WHEN 'DH' THEN 'Department Head' END,
            'leader_name', public.wellbeing_log_text(v_in->>'leaderName'),
            'department', CASE WHEN v_in->>'role' = 'DH' THEN public.wellbeing_log_text(v_in->>'department') END)
    END);

    -- Nama utama ikut di judul entri agar terlihat di daftar log
    v_name := CASE p_kind
        WHEN 'condolence' THEN v_data->>'parent_name'
        WHEN 'wedding' THEN NULLIF(concat_ws(' & ', v_data->>'employee', v_data->>'spouse'), '')
        WHEN 'baby' THEN v_data->>'baby_name'
        ELSE v_data->>'leader_name'
    END;
    v_label := v_label || CASE p_channel WHEN 'share' THEN ' · dibagikan' ELSE ' · diunduh' END
                       || CASE WHEN v_name IS NOT NULL THEN ' · ' || v_name ELSE '' END;

    -- Pengaman dari perulangan tak sengaja: maks. 30 catatan per admin per menit
    IF (SELECT count(*) FROM public.admin_activity_log
        WHERE actor_id = v_uid AND table_name = 'wellbeing' AND created_at > now() - INTERVAL '1 minute') >= 30 THEN
        RETURN;
    END IF;

    INSERT INTO public.admin_activity_log (actor_id, actor_email, action, table_name, row_id, label, changed_fields, new_data)
    VALUES (v_uid, coalesce((SELECT email FROM public.admin_profiles WHERE user_id = v_uid), ''),
            'generate', 'wellbeing', p_kind, v_label, '{}', CASE WHEN v_data = '{}'::jsonb THEN NULL ELSE v_data END);
END;
$$;

-- Teks isian: spasi dirapikan, maks. 80 karakter, kosong → NULL
CREATE OR REPLACE FUNCTION public.wellbeing_log_text(p TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public AS $$
    SELECT NULLIF(left(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), 80), '')
$$;

REVOKE ALL ON FUNCTION public.log_wellbeing_card(TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_wellbeing_card(TEXT, TEXT, JSONB) TO authenticated;
REVOKE ALL ON FUNCTION public.wellbeing_log_text(TEXT) FROM PUBLIC, anon;
