-- Kunci search_path dua fungsi bantu (saran Supabase security advisor: function_search_path_mutable).
-- Hanya mengubah atribut fungsi; tidak ada data yang disentuh. Idempotent.
ALTER FUNCTION public.form_event_id(public.forms) SET search_path = public;
ALTER FUNCTION public.submission_participant_name(public.forms, jsonb) SET search_path = public;
