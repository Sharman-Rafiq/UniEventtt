-- =====================================================================
-- UniEvent · 02_tables.sql
-- CREATE TABLE definitions: PRIMARY KEY, FOREIGN KEY (with ON DELETE
-- rules), NOT NULL and DEFAULT. Named CHECK and UNIQUE rules are in
-- 03_rules.sql.
-- =====================================================================

-- Every person using the app; one row per Supabase Auth account
CREATE TABLE public.users (
    user_id     UUID         PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
    full_name   VARCHAR(100) NOT NULL,
    email       VARCHAR(150) NOT NULL,
    roll_no     VARCHAR(20),
    role        VARCHAR(20)  NOT NULL DEFAULT 'student',
    created_at  TIMESTAMP    NOT NULL DEFAULT now()
);

-- University societies and departments that hold events
CREATE TABLE public.societies (
    society_id    SERIAL       PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    description   TEXT,
    organizer_id  UUID         REFERENCES public.users (user_id) ON DELETE SET NULL,
    created_at    TIMESTAMP    NOT NULL DEFAULT now()
);

-- Event categories; parent_category_id is a self-reference (category/parent)
CREATE TABLE public.categories (
    category_id         SERIAL      PRIMARY KEY,
    name                VARCHAR(50) NOT NULL,
    parent_category_id  INT         REFERENCES public.categories (category_id) ON DELETE SET NULL
);

-- Events posted by a society
CREATE TABLE public.events (
    event_id     SERIAL       PRIMARY KEY,
    society_id   INT          NOT NULL REFERENCES public.societies (society_id) ON DELETE CASCADE,
    category_id  INT          REFERENCES public.categories (category_id) ON DELETE SET NULL,
    created_by   UUID         NOT NULL REFERENCES public.users (user_id) ON DELETE RESTRICT,
    title        VARCHAR(150) NOT NULL,
    description  TEXT,
    venue        VARCHAR(100) NOT NULL,
    start_time   TIMESTAMP    NOT NULL,
    end_time     TIMESTAMP    NOT NULL,
    max_seats    INT          NOT NULL,
    status       VARCHAR(20)  NOT NULL DEFAULT 'upcoming',
    created_at   TIMESTAMP    NOT NULL DEFAULT now()
);

-- Junction table that resolves the students M:N events relationship
CREATE TABLE public.registrations (
    registration_id  SERIAL      PRIMARY KEY,
    event_id         INT         NOT NULL REFERENCES public.events (event_id) ON DELETE CASCADE,
    user_id          UUID        NOT NULL REFERENCES public.users (user_id) ON DELETE CASCADE,
    status           VARCHAR(20) NOT NULL DEFAULT 'registered',
    registered_at    TIMESTAMP   NOT NULL DEFAULT now()
);

-- Internal log of important actions (written only by functions and triggers)
CREATE TABLE audit.activity_log (
    log_id      BIGSERIAL   PRIMARY KEY,
    action      VARCHAR(40) NOT NULL,
    table_name  VARCHAR(40) NOT NULL,
    record_id   INT,
    user_id     UUID        REFERENCES public.users (user_id) ON DELETE SET NULL,
    details     JSONB       NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMP   NOT NULL DEFAULT now()
);
