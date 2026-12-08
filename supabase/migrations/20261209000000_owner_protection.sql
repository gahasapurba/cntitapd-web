-- Akun Pemilik (owner) dilindungi — disetujui pemilik 8 Des 2026, sama dengan Bapekkris.
--   * Satu akun super admin ditandai is_owner. Tidak ada yang bisa mencabut atau menurunkan Pemilik.
--   * Hanya Pemilik yang boleh mencabut atau menurunkan super admin lain (super admin biasa tetap
--     mengelola admin divisi).
--   * Tanda Pemilik tidak bisa diberikan/dipindah dari aplikasi; hanya lewat SQL (konsol/Management API).
-- Dijaga oleh trigger di tabel, jadi berlaku untuk RPC assign/revoke_admin_role maupun tulis langsung
-- lewat PostgREST. Sesi tanpa JWT (konsol SQL, service role, skrip restore) tidak dibatasi.
-- Aditif & idempoten: kolom baru dengan default, constraint/indeks/trigger dibuat bila belum ada.

ALTER TABLE public.admin_profiles ADD COLUMN IF NOT EXISTS is_owner BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'owner_must_be_super_admin') THEN
        ALTER TABLE public.admin_profiles
            ADD CONSTRAINT owner_must_be_super_admin CHECK (NOT is_owner OR role = 'super_admin');
    END IF;
END $$;

-- Paling banyak satu Pemilik
CREATE UNIQUE INDEX IF NOT EXISTS admin_profiles_single_owner ON public.admin_profiles ((true)) WHERE is_owner;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT EXISTS (SELECT 1 FROM public.admin_profiles WHERE user_id = (SELECT auth.uid()) AND is_owner);
$$;
REVOKE ALL ON FUNCTION public.is_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_admin_profiles()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    -- Konsol SQL / service role / restore: tidak dibatasi
    IF (SELECT auth.uid()) IS NULL THEN
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.is_owner THEN RAISE EXCEPTION 'OWNER_FLAG_LOCKED'; END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD.is_owner THEN RAISE EXCEPTION 'OWNER_PROTECTED'; END IF;
        IF OLD.role = 'super_admin' AND NOT public.is_owner() THEN RAISE EXCEPTION 'ONLY_OWNER_MANAGES_SUPER_ADMIN'; END IF;
        RETURN OLD;
    END IF;

    -- UPDATE
    IF NEW.is_owner IS DISTINCT FROM OLD.is_owner THEN
        RAISE EXCEPTION '%', CASE WHEN OLD.is_owner THEN 'OWNER_PROTECTED' ELSE 'OWNER_FLAG_LOCKED' END;
    END IF;
    IF OLD.is_owner AND NEW.role <> 'super_admin' THEN RAISE EXCEPTION 'OWNER_PROTECTED'; END IF;
    IF OLD.role = 'super_admin' AND NEW.role <> 'super_admin' AND NOT public.is_owner() THEN
        RAISE EXCEPTION 'ONLY_OWNER_MANAGES_SUPER_ADMIN';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_admin_profiles() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_admin_profiles ON public.admin_profiles;
CREATE TRIGGER trg_guard_admin_profiles
    BEFORE INSERT OR UPDATE OR DELETE ON public.admin_profiles
    FOR EACH ROW EXECUTE FUNCTION public.guard_admin_profiles();

-- Pemilik awal: super admin paling awal, hanya bila belum ada Pemilik
UPDATE public.admin_profiles SET is_owner = true
WHERE user_id = (
        SELECT user_id FROM public.admin_profiles
        WHERE role = 'super_admin'
        ORDER BY created_at NULLS LAST, user_id
        LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM public.admin_profiles WHERE is_owner);
