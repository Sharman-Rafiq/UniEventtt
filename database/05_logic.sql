-- =====================================================================
-- UniEvent · 05_logic.sql
-- PL/pgSQL functions, RPC actions and triggers
--   get_seats_left()           scalar function       (used by register_for_event)
--   get_event_registrations()  table-valued function (Organizer Dashboard report)
--   register_for_event()       multi-step RPC action (Events page "Register Now")
--   cancel_registration()      RPC action            (Events page "Cancel Registration")
--   is_admin()                 scalar function       (guards every admin_* function)
--   admin_list_users()         table-valued function (Admin Portal: Users)
--   admin_list_societies()     table-valued function (Admin Portal: Societies)
--   admin_recent_activity()    table-valued function (Admin Portal: Activity log)
--   admin_set_user_role()      RPC action            (Admin Portal: role dropdown)
--   admin_create_society()     RPC action            (Admin Portal: "Add Society")
--   admin_cancel_event()       RPC action            (Admin Portal: "Cancel")
--   handle_new_user()          trigger: auth signup -> public.users
--   log_event_change()         trigger: events -> audit.activity_log
-- =====================================================================


-- ---------------------------------------------------------------------
-- Scalar function: seats still free for one event
-- ---------------------------------------------------------------------
CREATE FUNCTION public.get_seats_left(p_event_id INT)
RETURNS INT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_max_seats INT;
    v_taken     INT;
BEGIN
    SELECT max_seats INTO v_max_seats
    FROM public.events
    WHERE event_id = p_event_id;

    IF v_max_seats IS NULL THEN
        RETURN 0;
    END IF;

    SELECT COUNT(*) INTO v_taken
    FROM public.registrations
    WHERE event_id = p_event_id
      AND status   = 'registered';

    RETURN v_max_seats - v_taken;
END;
$$;


-- ---------------------------------------------------------------------
-- Table-valued function: registered students of one event
-- Only the event's organizer or an admin gets rows back.
-- ---------------------------------------------------------------------
CREATE FUNCTION public.get_event_registrations(p_event_id INT)
RETURNS TABLE (
    full_name      VARCHAR,
    email          VARCHAR,
    roll_no        VARCHAR,
    status         VARCHAR,
    registered_at  TIMESTAMP
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.events e
        WHERE e.event_id = p_event_id
          AND (e.created_by = auth.uid()
               OR EXISTS (SELECT 1 FROM public.users u
                          WHERE u.user_id = auth.uid() AND u.role = 'admin'))
    ) THEN
        RETURN;
    END IF;

    RETURN QUERY
    SELECT u.full_name, u.email, u.roll_no, r.status, r.registered_at
    FROM public.registrations r
    INNER JOIN public.users u ON u.user_id = r.user_id
    WHERE r.event_id = p_event_id
    ORDER BY r.registered_at;
END;
$$;


-- ---------------------------------------------------------------------
-- Multi-step RPC action: register the logged-in student for an event
--   1. check the user is logged in
--   2. lock the event row (stops two students taking the last seat)
--   3. check the event is open and has not started
--   4. check seats with get_seats_left()
--   5. insert the registration (or re-activate a cancelled one)
--   6. write an audit log entry
-- Frontend: supabase.rpc('register_for_event', { p_event_id })
-- ---------------------------------------------------------------------
CREATE FUNCTION public.register_for_event(p_event_id INT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_user_id  UUID := auth.uid();
    v_event    public.events%ROWTYPE;
    v_reg_id   INT;
BEGIN
    -- Step 1
    IF v_user_id IS NULL THEN
        RETURN 'Please log in first';
    END IF;

    -- Step 2
    SELECT * INTO v_event
    FROM public.events
    WHERE event_id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN 'Event not found';
    END IF;

    -- Step 3
    IF v_event.status <> 'upcoming' THEN
        RETURN 'Registration is closed for this event';
    END IF;

    IF v_event.start_time <= (now() AT TIME ZONE 'Asia/Karachi') THEN
        RETURN 'This event has already started';
    END IF;

    -- Step 4
    IF public.get_seats_left(p_event_id) <= 0 THEN
        RETURN 'Sorry, all seats are full';
    END IF;

    -- Step 5
    INSERT INTO public.registrations (event_id, user_id, status)
    VALUES (p_event_id, v_user_id, 'registered')
    ON CONFLICT ON CONSTRAINT uq_registrations_event_user
    DO UPDATE SET status = 'registered', registered_at = now()
    WHERE public.registrations.status = 'cancelled'
    RETURNING registration_id INTO v_reg_id;

    IF v_reg_id IS NULL THEN
        RETURN 'You are already registered for this event';
    END IF;

    -- Step 6
    INSERT INTO audit.activity_log (action, table_name, record_id, user_id, details)
    VALUES ('registered', 'registrations', v_reg_id, v_user_id,
            jsonb_build_object('event_id', p_event_id, 'event_title', v_event.title));

    RETURN 'Registered successfully';
END;
$$;


-- ---------------------------------------------------------------------
-- RPC action: cancel the logged-in student's registration
-- ---------------------------------------------------------------------
CREATE FUNCTION public.cancel_registration(p_event_id INT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_reg_id  INT;
BEGIN
    UPDATE public.registrations
    SET status = 'cancelled'
    WHERE event_id = p_event_id
      AND user_id  = v_user_id
      AND status   = 'registered'
    RETURNING registration_id INTO v_reg_id;

    IF v_reg_id IS NULL THEN
        RETURN 'No active registration found';
    END IF;

    INSERT INTO audit.activity_log (action, table_name, record_id, user_id, details)
    VALUES ('registration_cancelled', 'registrations', v_reg_id, v_user_id,
            jsonb_build_object('event_id', p_event_id));

    RETURN 'Registration cancelled';
END;
$$;


-- ---------------------------------------------------------------------
-- Trigger: create a public.users row for every new Supabase Auth signup
--   Student signup   -> role 'student'
--   Organizer signup -> role 'organizer'
--   Admin signup     -> role 'admin' only with the correct admin access
--                       code; a wrong code gives a student account
-- ---------------------------------------------------------------------
CREATE FUNCTION public.handle_new_user()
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

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- ---------------------------------------------------------------------
-- Trigger: log event creation and cancellation in audit.activity_log
-- ---------------------------------------------------------------------
CREATE FUNCTION public.log_event_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit.activity_log (action, table_name, record_id, user_id, details)
        VALUES ('event_created', 'events', NEW.event_id, NEW.created_by,
                jsonb_build_object('title', NEW.title));
    ELSIF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
        INSERT INTO audit.activity_log (action, table_name, record_id, user_id, details)
        VALUES ('event_cancelled', 'events', NEW.event_id, auth.uid(),
                jsonb_build_object('title', NEW.title));
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_events_audit
AFTER INSERT OR UPDATE OF status ON public.events
FOR EACH ROW EXECUTE FUNCTION public.log_event_change();


-- =====================================================================
-- Admin Portal functions
-- Every admin_* function first checks is_admin(), so a student or
-- organizer calling them gets nothing back.
-- =====================================================================

-- Scalar function: is the logged-in user an admin?
CREATE FUNCTION public.is_admin()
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
CREATE FUNCTION public.admin_list_users()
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
CREATE FUNCTION public.admin_list_societies()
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
CREATE FUNCTION public.admin_recent_activity(p_limit INT DEFAULT 20)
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
CREATE FUNCTION public.admin_set_user_role(p_user_id UUID, p_role VARCHAR)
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
CREATE FUNCTION public.admin_create_society(p_name VARCHAR, p_description TEXT, p_organizer_id UUID)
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
CREATE FUNCTION public.admin_cancel_event(p_event_id INT)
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
-- Execute rights: only logged-in users call the app functions
-- ---------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.get_seats_left(INT),
                           public.get_event_registrations(INT),
                           public.register_for_event(INT),
                           public.cancel_registration(INT),
                           public.handle_new_user(),
                           public.log_event_change(),
                           public.is_admin(),
                           public.admin_list_users(),
                           public.admin_list_societies(),
                           public.admin_recent_activity(INT),
                           public.admin_set_user_role(UUID, VARCHAR),
                           public.admin_create_society(VARCHAR, TEXT, UUID),
                           public.admin_cancel_event(INT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_seats_left(INT),
                          public.get_event_registrations(INT),
                          public.register_for_event(INT),
                          public.cancel_registration(INT),
                          public.is_admin(),
                          public.admin_list_users(),
                          public.admin_list_societies(),
                          public.admin_recent_activity(INT),
                          public.admin_set_user_role(UUID, VARCHAR),
                          public.admin_create_society(VARCHAR, TEXT, UUID),
                          public.admin_cancel_event(INT)
TO authenticated;
