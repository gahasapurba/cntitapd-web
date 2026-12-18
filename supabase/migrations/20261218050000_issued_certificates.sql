-- Sertifikat kepengurusan & sertifikat custom (sama di cnt-it-apd-web dan bapekkris-web, disetujui pemilik
-- 18 Des 2026). Aditif & idempoten; tidak menyentuh data lama.
--   * certificates: satu baris per penerima, isinya disalin saat terbit. Data pengurus boleh diganti atau dihapus,
--     sertifikat lama tetap sama.
--   * Isi terkunci: klien hanya diberi izin UPDATE kolom revoked_at (cabut / batalkan pencabutan).
--     Yang boleh dihapus hanya sertifikat yang sudah dicabut.
--   * Hanya super admin yang menerbitkan dan melihat daftar. Publik hanya lewat get_issued_certificate() dengan
--     ID acak (crt-<uuid>), yaitu isi QR/tautan sertifikat. Sertifikat yang dicabut tidak mengembalikan nama.

CREATE TABLE IF NOT EXISTS public.certificates (
    id TEXT PRIMARY KEY CHECK (id ~ '^crt-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
    batch_id TEXT NOT NULL CHECK (char_length(batch_id) BETWEEN 8 AND 60),
    kind TEXT NOT NULL CHECK (kind IN ('tenure', 'custom')),
    tenure_id TEXT REFERENCES public.tenures(id) ON DELETE SET NULL,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 120),
    heading TEXT NOT NULL CHECK (char_length(btrim(heading)) BETWEEN 3 AND 60),
    intro TEXT NOT NULL DEFAULT '' CHECK (char_length(intro) <= 80),
    recipient_name TEXT NOT NULL CHECK (char_length(btrim(recipient_name)) BETWEEN 2 AND 80),
    opening TEXT NOT NULL DEFAULT '' CHECK (char_length(opening) <= 120),
    highlight TEXT NOT NULL DEFAULT '' CHECK (char_length(highlight) <= 140),
    closing TEXT NOT NULL DEFAULT '' CHECK (char_length(closing) <= 180),
    date_line TEXT NOT NULL DEFAULT '' CHECK (char_length(date_line) <= 80),
    with_signature BOOLEAN NOT NULL DEFAULT true,
    signers JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(signers) = 'array' AND jsonb_array_length(signers) BETWEEN 1 AND 2),
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_certificates_batch ON public.certificates (created_at DESC, batch_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_certificates_tenure_id ON public.certificates (tenure_id);

ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.certificates FROM anon, authenticated;
GRANT SELECT, DELETE ON public.certificates TO authenticated;
GRANT INSERT (id, batch_id, kind, tenure_id, title, heading, intro, recipient_name, opening, highlight, closing, date_line, with_signature, signers, sort_order)
    ON public.certificates TO authenticated;
GRANT UPDATE (revoked_at) ON public.certificates TO authenticated;
GRANT ALL ON public.certificates TO service_role;

DROP POLICY IF EXISTS "Super admin read certificates" ON public.certificates;
CREATE POLICY "Super admin read certificates" ON public.certificates FOR SELECT TO authenticated USING ((SELECT public.is_super_admin()));
DROP POLICY IF EXISTS "Super admin issue certificates" ON public.certificates;
CREATE POLICY "Super admin issue certificates" ON public.certificates FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_super_admin()));
DROP POLICY IF EXISTS "Super admin revoke certificates" ON public.certificates;
CREATE POLICY "Super admin revoke certificates" ON public.certificates FOR UPDATE TO authenticated
    USING ((SELECT public.is_super_admin())) WITH CHECK ((SELECT public.is_super_admin()));
DROP POLICY IF EXISTS "Super admin delete revoked certificates" ON public.certificates;
CREATE POLICY "Super admin delete revoked certificates" ON public.certificates FOR DELETE TO authenticated
    USING (revoked_at IS NOT NULL AND (SELECT public.is_super_admin()));

-- status: 'issued' | 'revoked' | (tanpa baris = ID tidak dikenal)
CREATE OR REPLACE FUNCTION public.get_issued_certificate(p_id TEXT)
RETURNS TABLE (
    status TEXT, id TEXT, title TEXT, heading TEXT, intro TEXT, recipient_name TEXT, opening TEXT, highlight TEXT, closing TEXT,
    date_line TEXT, with_signature BOOLEAN, signers JSONB, created_at TIMESTAMPTZ
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT 'issued', c.id, c.title, c.heading, c.intro, c.recipient_name, c.opening, c.highlight, c.closing, c.date_line, c.with_signature, c.signers, c.created_at
    FROM public.certificates c WHERE c.id = btrim(coalesce(p_id, '')) AND c.revoked_at IS NULL
    UNION ALL
    SELECT 'revoked', c.id, '', '', '', '', '', '', '', '', false, '[]'::jsonb, NULL
    FROM public.certificates c WHERE c.id = btrim(coalesce(p_id, '')) AND c.revoked_at IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.get_issued_certificate(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_issued_certificate(TEXT) TO anon, authenticated, service_role;

-- Penerbitan, pencabutan, dan penghapusan masuk log aktivitas admin
DROP TRIGGER IF EXISTS trg_admin_activity ON public.certificates;
CREATE TRIGGER trg_admin_activity AFTER INSERT OR UPDATE OR DELETE ON public.certificates
    FOR EACH ROW EXECUTE FUNCTION public.log_admin_activity();

NOTIFY pgrst, 'reload schema';

-- Rollback manual (hanya bila disetujui): DROP FUNCTION public.get_issued_certificate(TEXT); DROP TABLE public.certificates;
