# UniEvent – Database README

CS431L Advance Database Management Systems Lab · UMT
Stack: Next.js on Vercel · Supabase (PostgreSQL) · GitHub

## SQL run order

Run the files in the Supabase SQL Editor in this order. Each file is also saved there as a saved query with the same name.

| # | File | What it creates |
| --- | --- | --- |
| 1 | `database/01_schema.sql` | `audit` and `analytics` schemas, `pgcrypto` extension, schema access |
| 2 | `database/02_tables.sql` | 6 tables with PRIMARY KEY, FOREIGN KEY (ON DELETE rules), NOT NULL, DEFAULT |
| 3 | `database/03_rules.sql` | Named CHECK and UNIQUE constraints, Row Level Security policies, table privileges |
| 4 | `database/04_queries_views.sql` | 7 views: joins, subqueries, CTEs, recursive CTE |
| 5 | `database/05_logic.sql` | PL/pgSQL functions, RPC actions and triggers |
| 6 | `database/06_seed.sql` | Sample data for testing only |

Files 01 → 05 run top to bottom on a fresh database. Test data lives only in `06_seed.sql`.

## Schemas

| Schema | Contents |
| --- | --- |
| `public` | App-facing tables, `event_details` view, RPC functions |
| `audit` | `activity_log` table, written only by functions and triggers (not exposed to the app) |
| `analytics` | Reporting views shown on the Reports and Analytics pages |

The `analytics` schema is added to **Exposed schemas** in Supabase → Project Settings → Data API, so the app reads it with `supabase.schema('analytics')`.

## Requirement mapping

### 1. Schema and constraints

| Requirement | SQL file | Database object |
| --- | --- | --- |
| Custom schemas | `01_schema.sql` | `audit`, `analytics` |
| PRIMARY KEY | `02_tables.sql` | every table (`user_id`, `society_id`, `category_id`, `event_id`, `registration_id`, `log_id`) |
| FOREIGN KEY + ON DELETE | `02_tables.sql` | `CASCADE` (events → society, registrations → event/user), `SET NULL` (category, organizer, parent category), `RESTRICT` (events → created_by) |
| NOT NULL, DEFAULT | `02_tables.sql` | e.g. `role DEFAULT 'student'`, `status DEFAULT 'upcoming'`, `created_at DEFAULT now()` |
| Named UNIQUE | `03_rules.sql` | `uq_users_email`, `uq_users_roll_no`, `uq_societies_name`, `uq_categories_name`, `uq_registrations_event_user` |
| Named CHECK | `03_rules.sql` | `chk_users_role`, `chk_users_email`, `chk_events_max_seats`, `chk_events_time_order`, `chk_events_status`, `chk_registrations_status`, `chk_categories_no_self`, and more |

### 2. Advanced joins – Reports page

| Requirement | SQL file | Database object | App page |
| --- | --- | --- | --- |
| INNER JOIN, LEFT JOIN, COALESCE | `04_queries_views.sql` | `public.event_details` | `/events` – event cards |
| GROUP BY + HAVING, COALESCE | `04_queries_views.sql` | `analytics.v_society_activity` | `/reports` – Society Activity |
| SELF JOIN (category → parent) | `04_queries_views.sql` | `analytics.v_category_hierarchy` | `/reports` – Category Hierarchy |
| FULL OUTER JOIN | `04_queries_views.sql` | `analytics.v_category_coverage` | `/reports` – Category Coverage |

### 3. Subqueries, CTEs and views – Analytics page

| Requirement | SQL file | Database object | App page |
| --- | --- | --- | --- |
| Correlated subquery (NOT EXISTS) | `04_queries_views.sql` | `analytics.v_events_without_registrations` | `/analytics` – Events That Need Promotion |
| Regular CTE (WITH) | `04_queries_views.sql` | `analytics.v_dashboard_summary` | `/analytics` – Summary cards |
| Recursive CTE (WITH RECURSIVE) | `04_queries_views.sql` | `analytics.v_category_tree` | `/analytics` – Category Tree |
| At least 2 views shown in UI | `04_queries_views.sql` | 7 views, all shown on `/events`, `/reports`, `/analytics` | – |

### 4. Functions and RPC

| Requirement | SQL file | Database object | App page / button |
| --- | --- | --- | --- |
| Scalar PL/pgSQL function | `05_logic.sql` | `public.get_seats_left(event_id)` returns INT | used inside `register_for_event` |
| Table-valued function (RETURNS TABLE) | `05_logic.sql` | `public.get_event_registrations(event_id)` | `/organizer` – **View students** |
| Multi-step action via `supabase.rpc()` | `05_logic.sql` | `public.register_for_event(event_id)`: login check → lock event row → status/time check → seat check → insert → audit log | `/events` – **Register Now** |
| Extra RPC action | `05_logic.sql` | `public.cancel_registration(event_id)` | `/events` – **Cancel Registration** |
| Triggers | `05_logic.sql` | `on_auth_user_created` (signup → `public.users`), `trg_events_audit` (events → `audit.activity_log`) | `/signup`, `/organizer` – **Publish Event**, **Cancel event** |

## Security

- Row Level Security is on for every table.
- Students see only their own profile and registrations. Organizers create and edit only their own events.
- Registrations change only through the RPC functions, which run as `SECURITY DEFINER` with `search_path = ''`.
- Anonymous visitors can read events and reports but cannot call the RPC functions.
