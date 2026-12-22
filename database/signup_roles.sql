-- =====================================================================
-- UniEvent · Signup roles (run ONCE in the Supabase SQL Editor)
-- Lets people sign up as student, organizer or admin.
-- Admin signup needs the admin access code: UMT-ADMIN-2026
-- (to use a different code, change it in the function below)
-- =====================================================================

-- ---------------------------------------------------------------------
-- Trigger: create a public.users row for every new Supabase Auth signup
--   Student signup   -> role 'student'
--   Organizer signup -> role 'organizer'
--   Admin signup     -> role 'admin' only with the correct admin access
--                       code; a wrong code gives a student account
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_requested  TEXT := NEW.raw_user_meta_data ->> 'role';
    v_role       VARCHAR(20) := 'student';
BEGIN
    IF v_requested = 'organizer' THEN
        v_role := 'organizer';
    ELSIF v_requested = 'admin'
      AND NEW.raw_user_meta_data ->> 'admin_code' = 'UMT-ADMIN-2026' THEN
        v_role := 'admin';
    END IF;

    INSERT INTO public.users (user_id, full_name, email, roll_no, role)
    VALUES (
        NEW.id,
        COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
        NEW.email,
        NULLIF(trim(NEW.raw_user_meta_data ->> 'roll_no'), ''),
        v_role
    );
    RETURN NEW;
END;
$$;

