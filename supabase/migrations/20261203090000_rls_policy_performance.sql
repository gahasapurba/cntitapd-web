-- Performance Advisor cleanup (same result as Bapekkris/QuickDrop/Gahasa Finance: 0 WARN).
-- Access rules do NOT change:
--   1. Admin "write" policies were FOR ALL, so they also applied to SELECT and overlapped the public read
--      policy (multiple_permissive_policies). Every read policy already lets those admins see the rows
--      (true / is_admin() / is_super_admin()), so the write policies are split into INSERT/UPDATE/DELETE.
--   2. faqs: the public "ask a question" INSERT and the super-admin INSERT become one INSERT policy (same OR).
--   3. admin_profiles: auth.uid() wrapped in a sub-select so it is evaluated once per query (auth_rls_initplan).
-- Idempotent: every policy is dropped (old and new names) before it is created.

DO $do$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('admin_profiles', 'Super admin write admin_profiles', 'is_super_admin()'),
      ('brand_assets',   'Super admin write brand_assets',   'is_super_admin()'),
      ('departments',    'Super admin write departments',    'is_super_admin()'),
      ('divisions',      'Super admin write divisions',      'is_super_admin()'),
      ('events',         'Division admin write events',      'can_manage_division(division_id)'),
      ('faqs',           'Super admin write faqs',           'is_super_admin()'),
      ('forms',          'Admin write forms',                '(is_super_admin() OR can_manage_event(event_id))'),
      ('galleries',      'Division admin write galleries',   '(can_manage_division(division_id) OR can_manage_event(event_id))'),
      ('kudos',          'Super admin write kudos',          'is_super_admin()'),
      ('members',        'Division admin write members',     'can_manage_division(division_id)'),
      ('page_settings',  'Super admin write page_settings',  'is_super_admin()'),
      ('tenure_roles',   'Super admin write tenure_roles',   'is_super_admin()'),
      ('tenures',        'Super admin write tenures',        'is_super_admin()')
    ) AS t(tbl, pol, expr)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.pol, r.tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.pol || ' (insert)', r.tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.pol || ' (update)', r.tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.pol || ' (delete)', r.tbl);
    -- faqs INSERT is handled by the combined policy below
    IF r.tbl <> 'faqs' THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%s)', r.pol || ' (insert)', r.tbl, r.expr);
    END IF;
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)', r.pol || ' (update)', r.tbl, r.expr, r.expr);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (%s)', r.pol || ' (delete)', r.tbl, r.expr);
  END LOOP;
END
$do$;

-- faqs: visitors may only ask (unpublished, size limits); super admins may insert anything
DROP POLICY IF EXISTS "Public ask faqs" ON public.faqs;
DROP POLICY IF EXISTS "Insert faqs" ON public.faqs;
CREATE POLICY "Insert faqs" ON public.faqs FOR INSERT TO anon, authenticated WITH CHECK (
  is_super_admin()
  OR (
    is_published = false
    AND char_length(question) BETWEEN 8 AND 1000
    AND char_length(COALESCE(answer, '')) <= 5000
    AND char_length(COALESCE(asked_by, '')) <= 120
  )
);

-- admin_profiles: evaluate auth.uid() once per statement
DROP POLICY IF EXISTS "Read admin_profiles" ON public.admin_profiles;
CREATE POLICY "Read admin_profiles" ON public.admin_profiles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR is_super_admin());
