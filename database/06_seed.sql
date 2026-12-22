-- =====================================================================
-- UniEvent · 06_seed.sql
-- Sample data for testing only.
-- Before running: sign up once in the app, then put that email in the
-- organizer_email line below (it appears once, at the top).
-- Event dates are relative to today, so the events always stay upcoming.
-- =====================================================================

CREATE TEMP TABLE seed_settings AS
SELECT 'f2023266091@umt.edu.pk'::VARCHAR AS organizer_email;


-- ---------- users: copy any Auth accounts that do not have a profile yet ----------
INSERT INTO public.users (user_id, full_name, email, roll_no)
SELECT
    a.id,
    COALESCE(NULLIF(trim(a.raw_user_meta_data ->> 'full_name'), ''), split_part(a.email, '@', 1)),
    a.email,
    NULLIF(trim(a.raw_user_meta_data ->> 'roll_no'), '')
FROM auth.users a
WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE u.user_id = a.id);

UPDATE public.users
SET role = 'organizer'
WHERE email = (SELECT organizer_email FROM seed_settings);


-- ---------- categories: three levels for the self join and recursive CTE ----------
INSERT INTO public.categories (name) VALUES
    ('Academic'), ('Sports'), ('Cultural'), ('Competition');

INSERT INTO public.categories (name, parent_category_id)
SELECT v.name, p.category_id
FROM (VALUES
    ('Seminar',   'Academic'),
    ('Workshop',  'Academic'),
    ('Cricket',   'Sports'),
    ('Futsal',    'Sports'),
    ('Drama',     'Cultural'),
    ('Music',     'Cultural'),
    ('Hackathon', 'Competition')
) AS v(name, parent)
INNER JOIN public.categories p ON p.name = v.parent;

INSERT INTO public.categories (name, parent_category_id)
SELECT v.name, p.category_id
FROM (VALUES
    ('AI and Machine Learning', 'Workshop'),
    ('Web Development',         'Workshop')
) AS v(name, parent)
INNER JOIN public.categories p ON p.name = v.parent;


-- ---------- societies (Music Society has no events on purpose) ----------
INSERT INTO public.societies (name, description, organizer_id)
SELECT v.name, v.description, u.user_id
FROM (VALUES
    ('UMT Computing Society',    'Tech talks, hackathons and coding workshops'),
    ('UMT Sports Society',       'Sports galas and inter-department tournaments'),
    ('UMT Dramatics Club',       'Theatre and cultural performances'),
    ('UMT Entrepreneurship Hub', 'Startup talks and business competitions'),
    ('UMT Music Society',        'Concerts and open-mic nights')
) AS v(name, description)
LEFT JOIN public.users u ON u.email = (SELECT organizer_email FROM seed_settings);


-- ---------- events (one has no category on purpose, one is cancelled) ----------
INSERT INTO public.events
    (society_id, category_id, created_by, title, description, venue,
     start_time, end_time, max_seats, status)
SELECT
    s.society_id,
    c.category_id,
    u.user_id,
    v.title,
    v.description,
    v.venue,
    date_trunc('day', now() AT TIME ZONE 'Asia/Karachi') + v.starts,
    date_trunc('day', now() AT TIME ZONE 'Asia/Karachi') + v.starts + v.duration,
    v.max_seats,
    v.status
FROM (VALUES
    ('UMT Computing Society', 'AI and Machine Learning', 'AI Bootcamp 2027',
     'Hands-on workshop on building AI apps with Python.', 'Auditorium, SST Block',
     INTERVAL '5 days 10 hours', INTERVAL '3 hours', 100, 'upcoming'),
    ('UMT Computing Society', 'Web Development', 'Next.js and Supabase Crash Course',
     'Build and deploy a full-stack app in one afternoon.', 'Lab 3, SST Block',
     INTERVAL '8 days 14 hours', INTERVAL '2 hours', 40, 'upcoming'),
    ('UMT Computing Society', 'Hackathon', 'UMT Code Sprint',
     '12-hour team hackathon with cash prizes.', 'Main Hall',
     INTERVAL '20 days 9 hours', INTERVAL '12 hours', 120, 'upcoming'),
    ('UMT Sports Society', 'Cricket', 'Inter-Department Cricket Gala',
     'Annual cricket tournament between departments.', 'UMT Sports Ground',
     INTERVAL '7 days 14 hours', INTERVAL '4 hours', 60, 'upcoming'),
    ('UMT Sports Society', 'Futsal', 'Winter Futsal League',
     'Five-a-side futsal league for all students.', 'Indoor Sports Complex',
     INTERVAL '12 days 16 hours', INTERVAL '3 hours', 50, 'cancelled'),
    ('UMT Dramatics Club', 'Drama', 'Winter Drama Night',
     'Annual theatre performance by the Dramatics Club.', 'Main Auditorium',
     INTERVAL '15 days 18 hours', INTERVAL '3 hours', 150, 'upcoming'),
    ('UMT Entrepreneurship Hub', NULL, 'Startup Pitch Day',
     'Student teams pitch ideas to a panel of investors.', 'Business School Hall',
     INTERVAL '10 days 11 hours', INTERVAL '4 hours', 80, 'upcoming'),
    ('UMT Computing Society', 'Seminar', 'Career Seminar: Tech Jobs in Pakistan',
     'Industry speakers on jobs, internships and freelancing.', 'Room 4-201',
     INTERVAL '3 days 11 hours', INTERVAL '90 minutes', 2, 'upcoming')
) AS v(society, category, title, description, venue, starts, duration, max_seats, status)
INNER JOIN public.societies  s ON s.name  = v.society
LEFT  JOIN public.categories c ON c.name  = v.category
INNER JOIN public.users      u ON u.email = (SELECT organizer_email FROM seed_settings);


-- ---------- registrations: every existing student joins two events ----------
INSERT INTO public.registrations (event_id, user_id)
SELECT e.event_id, u.user_id
FROM public.users u
CROSS JOIN public.events e
WHERE u.role = 'student'
  AND e.title IN ('AI Bootcamp 2027', 'Inter-Department Cricket Gala')
ON CONFLICT ON CONSTRAINT uq_registrations_event_user DO NOTHING;

DROP TABLE seed_settings;
