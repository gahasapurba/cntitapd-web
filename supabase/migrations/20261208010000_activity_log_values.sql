-- Log aktivitas admin kini juga menyimpan NILAI sebelum/sesudah (disetujui pemilik 8 Des 2026; sama
-- dengan Bapekkris). Aditif & idempoten.
--   * update: hanya kolom yang berubah (old_data = nilai lama, new_data = nilai baru).
--   * insert: seluruh baris baru di new_data; delete: seluruh baris yang dihapus di old_data.
--   * created_at/updated_at tidak disalin. Baris log lama (sebelum migrasi ini) tetap tanpa nilai.
--   * Akses tetap: hanya super admin yang bisa membaca (policy & grant tidak berubah), tanpa grant
--     tulis dari klien, retensi 1 tahun. Data pribadi (mis. isian pendaftaran yang diubah admin) ikut
--     tersimpan selama retensi itu; halaman privasi menyebutkannya.

ALTER TABLE public.admin_activity_log ADD COLUMN IF NOT EXISTS old_data JSONB;
ALTER TABLE public.admin_activity_log ADD COLUMN IF NOT EXISTS new_data JSONB;

CREATE OR REPLACE FUNCTION public.log_admin_activity()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_new JSONB;
    v_old JSONB;
    v_row JSONB;
    v_changed TEXT[] := '{}';
    v_label TEXT;
    v_action TEXT := lower(TG_OP);
    v_old_data JSONB;
    v_new_data JSONB;
BEGIN
    IF v_actor IS NULL THEN
        RETURN NULL;
    END IF;
    IF TG_OP <> 'INSERT' THEN v_old := to_jsonb(OLD); END IF;
    IF TG_OP <> 'DELETE' THEN v_new := to_jsonb(NEW); END IF;
    v_row := coalesce(v_new, v_old);

    IF TG_OP = 'UPDATE' THEN
        SELECT coalesce(array_agg(k ORDER BY k), '{}') INTO v_changed
        FROM jsonb_object_keys(v_new) AS k
        WHERE k <> 'updated_at' AND (v_new -> k) IS DISTINCT FROM (v_old -> k);
        IF cardinality(v_changed) = 0 THEN
            RETURN NULL;
        END IF;
        SELECT jsonb_object_agg(k, v_old -> k), jsonb_object_agg(k, v_new -> k) INTO v_old_data, v_new_data
        FROM unnest(v_changed) AS k;
    ELSIF TG_OP = 'INSERT' THEN
        v_new_data := v_new - 'created_at' - 'updated_at';
    ELSE
        v_old_data := v_old - 'created_at' - 'updated_at';
    END IF;

    v_label := CASE TG_TABLE_NAME
        WHEN 'kudos' THEN 'Kudos untuk ' || coalesce(v_row->>'recipient', '')
        WHEN 'submissions' THEN 'Pendaftaran formulir ' || coalesce(v_row->>'form_id', '')
        WHEN 'event_rsvps' THEN 'RSVP acara ' || coalesce(v_row->>'event_id', '')
        WHEN 'lucky_draws' THEN 'Undian ' || coalesce(v_row->>'prize_name', '') || ' (acara ' || coalesce(v_row->>'event_id', '') || ')'
        WHEN 'admin_profiles' THEN coalesce(v_row->>'email', '') || ' (' || coalesce(v_row->>'role', '') || ')'
        WHEN 'page_settings' THEN 'Pengaturan ' || coalesce(v_row->>'key', '')
        WHEN 'faqs' THEN coalesce(v_row->>'question', '')
        ELSE coalesce(v_row->>'title', v_row->>'name', v_row->>'code', '')
    END;

    INSERT INTO public.admin_activity_log (actor_id, actor_email, action, table_name, row_id, label, changed_fields, old_data, new_data)
    VALUES (
        v_actor,
        coalesce((SELECT email FROM public.admin_profiles WHERE user_id = v_actor), ''),
        v_action,
        TG_TABLE_NAME,
        coalesce(v_row->>'id', v_row->>'key', v_row->>'user_id', ''),
        left(coalesce(v_label, ''), 200),
        v_changed,
        v_old_data,
        v_new_data
    );

    IF random() < 0.02 THEN
        DELETE FROM public.admin_activity_log WHERE created_at < now() - INTERVAL '1 year';
    END IF;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.log_admin_activity() FROM PUBLIC, anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Rollback manual: jalankan ulang definisi log_admin_activity dari 20261203020000 (tanpa nilai), lalu
-- ALTER TABLE public.admin_activity_log DROP COLUMN old_data, DROP COLUMN new_data (hanya bila disetujui).
