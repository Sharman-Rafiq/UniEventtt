-- =====================================================================
-- UniEvent · 04_queries_views.sql
-- Joins, subqueries, CTEs and CREATE VIEW definitions.
-- The app reads these views directly, so all filtering and grouping
-- happens in SQL, not in the frontend.
--   public.event_details                 -> Events page
--   analytics.v_society_activity         -> Reports page
--   analytics.v_category_hierarchy       -> Reports page
--   analytics.v_category_coverage        -> Reports page
--   analytics.v_dashboard_summary        -> Analytics page
--   analytics.v_events_without_registrations -> Analytics page
--   analytics.v_category_tree            -> Analytics page
-- =====================================================================


-- ---------------------------------------------------------------------
-- Event listing: INNER JOIN + LEFT JOIN + GROUP BY + COALESCE
-- ---------------------------------------------------------------------
CREATE VIEW public.event_details AS
SELECT
    e.event_id,
    e.title,
    COALESCE(e.description, '')                     AS description,
    e.venue,
    e.start_time,
    e.end_time,
    e.max_seats,
    e.status,
    e.society_id,
    s.name                                          AS society_name,
    COALESCE(c.name, 'Uncategorized')               AS category_name,
    COUNT(r.registration_id)                        AS registered_count,
    e.max_seats - COUNT(r.registration_id)          AS seats_left
FROM public.events e
INNER JOIN public.societies     s ON s.society_id  = e.society_id
LEFT  JOIN public.categories    c ON c.category_id = e.category_id
LEFT  JOIN public.registrations r ON r.event_id    = e.event_id
                                 AND r.status      = 'registered'
GROUP BY e.event_id, s.name, c.name;


-- ---------------------------------------------------------------------
-- Report 1: society activity
-- INNER JOIN + LEFT JOIN + GROUP BY ... HAVING + COALESCE
-- Only societies that have held at least one event appear.
-- ---------------------------------------------------------------------
CREATE VIEW analytics.v_society_activity AS
SELECT
    s.society_id,
    s.name                                                         AS society,
    COALESCE(u.full_name, 'Not assigned')                          AS organizer,
    COUNT(DISTINCT e.event_id)                                     AS total_events,
    COUNT(DISTINCT e.event_id) FILTER (WHERE e.status = 'upcoming') AS upcoming_events,
    COUNT(r.registration_id)                                       AS total_registrations,
    COALESCE(ROUND(COUNT(r.registration_id)::NUMERIC
                   / NULLIF(COUNT(DISTINCT e.event_id), 0), 1), 0) AS avg_registrations_per_event
FROM public.societies s
INNER JOIN public.events        e ON e.society_id = s.society_id
LEFT  JOIN public.registrations r ON r.event_id   = e.event_id
                                 AND r.status     = 'registered'
LEFT  JOIN public.users         u ON u.user_id    = s.organizer_id
GROUP BY s.society_id, s.name, u.full_name
HAVING COUNT(DISTINCT e.event_id) >= 1
ORDER BY total_registrations DESC, total_events DESC;


-- ---------------------------------------------------------------------
-- Report 2: category hierarchy
-- SELF JOIN (category -> parent category) + COALESCE
-- + scalar subquery for the number of events in each category
-- ---------------------------------------------------------------------
CREATE VIEW analytics.v_category_hierarchy AS
SELECT
    child.category_id,
    child.name                                   AS category,
    COALESCE(parent.name, 'Top level')           AS parent_category,
    (SELECT COUNT(*)
       FROM public.events e
      WHERE e.category_id = child.category_id)   AS event_count
FROM public.categories child
LEFT JOIN public.categories parent
       ON parent.category_id = child.parent_category_id
ORDER BY COALESCE(parent.name, child.name), parent.name IS NOT NULL, child.name;


-- ---------------------------------------------------------------------
-- Report 3: category coverage
-- FULL OUTER JOIN: shows categories with no events AND events with no
-- category in the same result
-- ---------------------------------------------------------------------
CREATE VIEW analytics.v_category_coverage AS
SELECT
    COALESCE(c.name, 'Uncategorized')        AS category,
    COALESCE(e.title, 'No events yet')       AS event_title,
    e.start_time,
    CASE
        WHEN c.category_id IS NULL THEN 'Event without category'
        WHEN e.event_id    IS NULL THEN 'Category without events'
        ELSE 'Matched'
    END                                      AS match_status
FROM public.categories c
FULL OUTER JOIN public.events e
             ON e.category_id = c.category_id
ORDER BY match_status, category, event_title;


-- ---------------------------------------------------------------------
-- Dashboard 1: summary cards
-- Regular CTE (WITH) combining three separate aggregates
-- ---------------------------------------------------------------------
CREATE VIEW analytics.v_dashboard_summary AS
WITH event_stats AS (
    SELECT
        COUNT(*)                                          AS total_events,
        COUNT(*) FILTER (WHERE status = 'upcoming')       AS upcoming_events,
        COALESCE(SUM(max_seats) FILTER (WHERE status <> 'cancelled'), 0) AS seats_offered
    FROM public.events
),
registration_stats AS (
    SELECT
        COUNT(*)                  AS active_registrations,
        COUNT(DISTINCT r.user_id) AS students_registered
    FROM public.registrations r
    INNER JOIN public.events e ON e.event_id = r.event_id
    WHERE r.status = 'registered'
      AND e.status <> 'cancelled'
),
user_stats AS (
    SELECT
        COUNT(*) FILTER (WHERE role = 'student')   AS total_students,
        COUNT(*) FILTER (WHERE role = 'organizer') AS total_organizers
    FROM public.users
)
SELECT
    es.total_events,
    es.upcoming_events,
    es.seats_offered,
    rs.active_registrations,
    rs.students_registered,
    us.total_students,
    us.total_organizers,
    COALESCE(ROUND(100.0 * rs.active_registrations / NULLIF(es.seats_offered, 0), 1), 0) AS seat_fill_rate
FROM event_stats es
CROSS JOIN registration_stats rs
CROSS JOIN user_stats us;


-- ---------------------------------------------------------------------
-- Dashboard 2: upcoming events that still need promotion
-- Correlated subquery with NOT EXISTS
-- ---------------------------------------------------------------------
CREATE VIEW analytics.v_events_without_registrations AS
SELECT
    e.event_id,
    e.title,
    s.name       AS society,
    e.start_time,
    e.max_seats
FROM public.events e
INNER JOIN public.societies s ON s.society_id = e.society_id
WHERE e.status = 'upcoming'
  AND NOT EXISTS (
        SELECT 1
        FROM public.registrations r
        WHERE r.event_id = e.event_id
          AND r.status   = 'registered'
      )
ORDER BY e.start_time;


-- ---------------------------------------------------------------------
-- Dashboard 3: full category tree with path and depth
-- Recursive CTE (WITH RECURSIVE) walking parent -> child categories
-- ---------------------------------------------------------------------
CREATE VIEW analytics.v_category_tree AS
WITH RECURSIVE category_tree AS (
    SELECT
        c.category_id,
        c.name,
        c.parent_category_id,
        0                  AS depth,
        c.name::TEXT       AS path
    FROM public.categories c
    WHERE c.parent_category_id IS NULL

    UNION ALL

    SELECT
        child.category_id,
        child.name,
        child.parent_category_id,
        ct.depth + 1,
        ct.path || ' > ' || child.name
    FROM public.categories child
    INNER JOIN category_tree ct ON child.parent_category_id = ct.category_id
)
SELECT
    ct.category_id,
    ct.name,
    ct.depth,
    ct.path,
    COUNT(e.event_id) AS event_count
FROM category_tree ct
LEFT JOIN public.events e ON e.category_id = ct.category_id
GROUP BY ct.category_id, ct.name, ct.depth, ct.path
ORDER BY ct.path;


-- ---------------------------------------------------------------------
-- Read access for the app
-- ---------------------------------------------------------------------
GRANT SELECT ON public.event_details               TO anon, authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA analytics     TO anon, authenticated;
