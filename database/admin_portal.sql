-- =====================================================================
-- UniEvent · Admin Portal (run ONCE in the Supabase SQL Editor)
-- Adds the admin functions to the existing database and makes your
-- account the admin. Change the email on the last line first.
-- =====================================================================

ALTER TABLE audit.activity_log
    DROP CONSTRAINT IF EXISTS chk_activity_action,
    ADD  CONSTRAINT chk_activity_action CHECK (action IN ('event_created', 'event_cancelled', 'registered',
                                                          'registration_cancelled', 'role_changed', 'society_created'));

-- =====================================================================
-- Admin Portal functions
-- Every admin_* function first checks is_admin(), so a student or
-- organizer calling them gets nothing back.
-- =====================================================================

-- Scalar function: is the logged-in user an admin?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.users
        WHERE user_id = auth.uid()
          AND role    = 'admin'
    );
END;
$$;


-- Table-valued function: every user with their registration count
CREATE OR REPLACE FUNCTION public.admin_list_users()
RETURNS TABLE (
    user_id        UUID,
    full_name      VARCHAR,
    email          VARCHAR,
    roll_no        VARCHAR,
    role           VARCHAR,
    created_at     TIMESTAMP,
    registrations  BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT u.user_id, u.full_name, u.email, u.roll_no, u.role, u.created_at,
           COUNT(r.registration_id)
    FROM public.users u
    LEFT JOIN public.registrations r
           ON r.user_id = u.user_id
          AND r.status  = 'registered'
    GROUP BY u.user_id
    ORDER BY u.role, u.full_name;
END;
$$;


-- Table-valued function: every society with its organizer and event count
CREATE OR REPLACE FUNCTION public.admin_list_societies()
RETURNS TABLE (
    society_id   INT,
    name         VARCHAR,
    description  TEXT,
    organizer    VARCHAR,
    event_count  BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT s.society_id, s.name, s.description,
           COALESCE(u.full_name, 'Not assigned')::VARCHAR,
           COUNT(e.event_id)
    FROM public.societies s
    LEFT JOIN public.users  u ON u.user_id    = s.organizer_id
    LEFT JOIN public.events e ON e.society_id = s.society_id
    GROUP BY s.society_id, u.full_name
    ORDER BY s.name;
END;
$$;


-- Table-valued function: latest entries from the internal audit log
CREATE OR REPLACE FUNCTION public.admin_recent_activity(p_limit INT DEFAULT 20)
RETURNS TABLE (
    created_at  TIMESTAMP,
    action      VARCHAR,
    done_by     VARCHAR,
    details     TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT a.created_at, a.action,
           COALESCE(u.full_name, 'System')::VARCHAR,
           COALESCE(a.details ->> 'title', a.details ->> 'event_title',
                    a.details ->> 'name',  a.details ->> 'new_role', '')
    FROM audit.activity_log a
    LEFT JOIN public.users u ON u.user_id = a.user_id
    ORDER BY a.created_at DESC, a.log_id DESC
    LIMIT p_limit;
END;
$$;


-- RPC action: change a user's role
CREATE OR REPLACE FUNCTION public.admin_set_user_role(p_user_id UUID, p_role VARCHAR)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RETURN 'Only admins can change roles';
    END IF;

    IF p_role NOT IN ('student', 'organizer', 'admin') THEN
        RETURN 'Invalid role';
    END IF;

    IF p_user_id = auth.uid() AND p_role <> 'admin' THEN
        RETURN 'You cannot remove your own admin role';
    END IF;

    UPDATE public.users SET role = p_role WHERE user_id = p_user_id;

    IF NOT FOUND THEN
        RETURN 'User not found';
    END IF;

    INSERT INTO audit.activity_log (action, table_name, user_id, details)
    VALUES ('role_changed', 'users', auth.uid(),
            jsonb_build_object('target_user', p_user_id, 'new_role', p_role));

    RETURN 'Role updated to ' || p_role;
END;
$$;


-- RPC action: add a society and assign its organizer
CREATE OR REPLACE FUNCTION public.admin_create_society(p_name VARCHAR, p_description TEXT, p_organizer_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_society_id INT;
BEGIN
    IF NOT public.is_admin() THEN
        RETURN 'Only admins can add societies';
    END IF;

    IF length(trim(COALESCE(p_name, ''))) = 0 THEN
        RETURN 'Society name is required';
    END IF;

    IF EXISTS (SELECT 1 FROM public.societies WHERE lower(name) = lower(trim(p_name))) THEN
        RETURN 'A society with this name already exists';
    END IF;

    IF p_organizer_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.users
        WHERE user_id = p_organizer_id AND role IN ('organizer', 'admin')
    ) THEN
        RETURN 'Chosen user is not an organizer';
    END IF;

    INSERT INTO public.societies (name, description, organizer_id)
    VALUES (trim(p_name), NULLIF(trim(p_description), ''), p_organizer_id)
    RETURNING society_id INTO v_society_id;

    INSERT INTO audit.activity_log (action, table_name, record_id, user_id, details)
    VALUES ('society_created', 'societies', v_society_id, auth.uid(),
            jsonb_build_object('name', trim(p_name)));

    RETURN 'Society added';
END;
$$;


-- RPC action: cancel any event (the events trigger writes the audit log)
CREATE OR REPLACE FUNCTION public.admin_cancel_event(p_event_id INT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RETURN 'Only admins can cancel any event';
    END IF;

    UPDATE public.events
    SET status = 'cancelled'
    WHERE event_id = p_event_id
      AND status   = 'upcoming';

    IF NOT FOUND THEN
        RETURN 'Event not found or already closed';
    END IF;

    RETURN 'Event cancelled';
END;
$$;


-- ---------------------------------------------------------------------
-- Execute rights
-- ---------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.is_admin(),
                           public.admin_list_users(),
                           public.admin_list_societies(),
                           public.admin_recent_activity(INT),
                           public.admin_set_user_role(UUID, VARCHAR),
                           public.admin_create_society(VARCHAR, TEXT, UUID),
                           public.admin_cancel_event(INT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_admin(),
                          public.admin_list_users(),
                          public.admin_list_societies(),
                          public.admin_recent_activity(INT),
                          public.admin_set_user_role(UUID, VARCHAR),
                          public.admin_create_society(VARCHAR, TEXT, UUID),
                          public.admin_cancel_event(INT)
TO authenticated;

-- Make your account the admin (change the email to the one you log in with)
UPDATE public.users SET role = 'admin' WHERE email = 'f2023266091@umt.edu.pk';
