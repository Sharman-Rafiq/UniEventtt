-- =====================================================================
-- UniEvent · 03_rules.sql
-- Named CHECK and UNIQUE constraints, then Row Level Security policies
-- and table privileges for the app roles (anon, authenticated).
-- =====================================================================

-- ---------- users ----------
ALTER TABLE public.users
    ADD CONSTRAINT uq_users_email        UNIQUE (email),
    ADD CONSTRAINT uq_users_roll_no      UNIQUE (roll_no),
    ADD CONSTRAINT chk_users_role        CHECK (role IN ('student', 'organizer', 'admin')),
    ADD CONSTRAINT chk_users_email       CHECK (email LIKE '%_@_%._%'),
    ADD CONSTRAINT chk_users_name_filled CHECK (length(trim(full_name)) > 0);

-- ---------- societies ----------
ALTER TABLE public.societies
    ADD CONSTRAINT uq_societies_name         UNIQUE (name),
    ADD CONSTRAINT chk_societies_name_filled CHECK (length(trim(name)) > 0);

-- ---------- categories ----------
ALTER TABLE public.categories
    ADD CONSTRAINT uq_categories_name       UNIQUE (name),
    ADD CONSTRAINT chk_categories_no_self   CHECK (parent_category_id IS NULL OR parent_category_id <> category_id);

-- ---------- events ----------
ALTER TABLE public.events
    ADD CONSTRAINT chk_events_title_filled    CHECK (length(trim(title)) > 0),
    ADD CONSTRAINT chk_events_max_seats       CHECK (max_seats BETWEEN 1 AND 5000),
    ADD CONSTRAINT chk_events_time_order      CHECK (end_time > start_time),
    ADD CONSTRAINT chk_events_status          CHECK (status IN ('upcoming', 'cancelled', 'completed'));

-- ---------- registrations ----------
ALTER TABLE public.registrations
    ADD CONSTRAINT uq_registrations_event_user UNIQUE (event_id, user_id),
    ADD CONSTRAINT chk_registrations_status    CHECK (status IN ('registered', 'cancelled', 'attended'));

-- ---------- audit.activity_log ----------
ALTER TABLE audit.activity_log
    ADD CONSTRAINT chk_activity_action CHECK (action IN ('event_created', 'event_cancelled', 'registered', 'registration_cancelled'));


-- =====================================================================
-- Row Level Security
-- =====================================================================
ALTER TABLE public.users         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.societies     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.activity_log   ENABLE ROW LEVEL SECURITY;

-- A user reads and updates only their own profile
CREATE POLICY users_select_own ON public.users
    FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY users_update_own ON public.users
    FOR UPDATE TO authenticated USING (user_id = auth.uid());

-- Societies, categories and events are public to read
CREATE POLICY societies_read_all  ON public.societies  FOR SELECT USING (true);
CREATE POLICY categories_read_all ON public.categories FOR SELECT USING (true);
CREATE POLICY events_read_all     ON public.events     FOR SELECT USING (true);

-- Only organizers and admins create events, and only in their own name
CREATE POLICY events_insert_organizer ON public.events
    FOR INSERT TO authenticated
    WITH CHECK (
        created_by = auth.uid()
        AND EXISTS (SELECT 1 FROM public.users u
                    WHERE u.user_id = auth.uid() AND u.role IN ('organizer', 'admin'))
    );

-- Organizers edit only their own events
CREATE POLICY events_update_own ON public.events
    FOR UPDATE TO authenticated USING (created_by = auth.uid());

-- A student sees only their own registrations; changes go through RPC functions
CREATE POLICY registrations_select_own ON public.registrations
    FOR SELECT TO authenticated USING (user_id = auth.uid());


-- =====================================================================
-- Table privileges for the app roles
-- =====================================================================
GRANT SELECT ON public.societies, public.categories, public.events TO anon, authenticated;
GRANT SELECT, UPDATE ON public.users         TO authenticated;
GRANT INSERT, UPDATE ON public.events        TO authenticated;
GRANT SELECT         ON public.registrations TO authenticated;
GRANT USAGE ON SEQUENCE public.events_event_id_seq TO authenticated;
