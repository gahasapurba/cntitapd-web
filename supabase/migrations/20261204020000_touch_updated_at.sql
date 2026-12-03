-- "Terakhir diubah" did not change after an admin edit (reported by the owner 4 Dec 2026).
-- Cause: updated_at only had DEFAULT now() (set on INSERT); the app's upserts never send it and no trigger
-- refreshed it, so it always showed the creation time.
-- Fix: one BEFORE UPDATE trigger on every public table with an updated_at column. It sets updated_at = now()
-- whenever the row actually changes (a no-op save leaves it alone). RPCs that already set updated_at = now()
-- (likes, check-in) behave the same. Additive & idempotent; existing data is not touched.

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN
    IF to_jsonb(NEW) - 'updated_at' IS DISTINCT FROM to_jsonb(OLD) - 'updated_at' THEN
        NEW.updated_at := now();
    END IF;
    RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.touch_updated_at() FROM PUBLIC;

DO $do$
DECLARE
    r record;
BEGIN
    FOR r IN
        SELECT c.table_name
        FROM information_schema.columns c
        JOIN information_schema.tables t USING (table_schema, table_name)
        WHERE c.table_schema = 'public' AND c.column_name = 'updated_at' AND t.table_type = 'BASE TABLE'
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_touch_updated_at ON public.%I', r.table_name);
        EXECUTE format('CREATE TRIGGER trg_touch_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at()', r.table_name);
    END LOOP;
END
$do$;
