-- Fase 4C-3 (disetujui pemilik 3 Des 2026): log aktivitas admin.
-- Aditif & idempoten. Trigger AFTER INSERT/UPDATE/DELETE di tabel yang dikelola admin mencatat siapa
-- (auth.uid() + email profil admin), kapan, aksi, tabel, id baris, label singkat, dan NAMA kolom yang
-- berubah. Isi kolom tidak disimpan (data pribadi pendaftar tidak masuk log).
--   * Hanya perubahan oleh pengguna yang login (auth.uid() terisi) yang dicatat; kiriman publik lewat
--     RPC (pendaftaran, kudos, aspirasi, RSVP) dan job service_role tidak dicatat.
--   * Update yang hanya menyentuh updated_at tidak dicatat (upsert massal tanpa perubahan).
--   * Log hanya bisa dibaca super admin dan tidak bisa diubah/dihapus dari klien (tanpa grant tulis).
--   * Retensi: baris lebih dari 1 tahun dihapus otomatis (sesekali, saat pencatatan).

CREATE TABLE IF NOT EXISTS public.admin_activity_log (
    id BIGSERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    actor_id UUID,
    actor_email TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
    table_name TEXT NOT NULL,
    row_id TEXT NOT NULL DEFAULT '',
    label TEXT NOT NULL DEFAULT '',
    changed_fields TEXT[] NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS idx_admin_activity_log_time ON public.admin_activity_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_log_actor ON public.admin_activity_log (actor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_activity_log_table ON public.admin_activity_log (table_name, created_at DESC);

ALTER TABLE public.admin_activity_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_activity_log FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.admin_activity_log_id_seq FROM anon, authenticated;
GRANT SELECT ON public.admin_activity_log TO authenticated;
GRANT ALL ON public.admin_activity_log TO service_role;
GRANT ALL ON SEQUENCE public.admin_activity_log_id_seq TO service_role;
DROP POLICY IF EXISTS "Super admin read activity log" ON public.admin_activity_log;
CREATE POLICY "Super admin read activity log" ON public.admin_activity_log FOR SELECT TO authenticated USING (public.is_super_admin());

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

    INSERT INTO public.admin_activity_log (actor_id, actor_email, action, table_name, row_id, label, changed_fields)
    VALUES (
        v_actor,
        coalesce((SELECT email FROM public.admin_profiles WHERE user_id = v_actor), ''),
        v_action,
        TG_TABLE_NAME,
        coalesce(v_row->>'id', v_row->>'key', v_row->>'user_id', ''),
        left(coalesce(v_label, ''), 200),
        v_changed
    );

    IF random() < 0.02 THEN
        DELETE FROM public.admin_activity_log WHERE created_at < now() - INTERVAL '1 year';
    END IF;
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.log_admin_activity() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'tenures', 'tenure_roles', 'departments', 'divisions', 'members', 'events', 'galleries', 'kudos', 'aspirasi',
        'forms', 'submissions', 'lucky_draws', 'event_rsvps', 'faqs', 'brand_assets', 'page_settings', 'admin_profiles'
    ] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_admin_activity ON public.%I;', tbl);
        EXECUTE format('CREATE TRIGGER trg_admin_activity AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_admin_activity();', tbl);
    END LOOP;
END $$;

-- Rollback manual (bila diperlukan): hapus trigger trg_admin_activity di tabel di atas, lalu
-- DROP FUNCTION public.log_admin_activity(); DROP TABLE public.admin_activity_log;
