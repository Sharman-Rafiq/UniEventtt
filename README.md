# UniEvent – University Event Management System

Advance Database Systems Lab (CS431L) project, UMT.
Next.js (App Router) + Tailwind CSS + Supabase (PostgreSQL) + Vercel.

## Features (MVP Version 1)
1. **User accounts and roles** – signup/login with Supabase Auth (student, organizer, admin)
2. **Event management** – organizers create events, view their events, cancel events
3. **Event registration** – students register or cancel; seat limit and duplicate checks run in the database

## Pages
| Page | Path |
| --- | --- |
| Home | `/` |
| Sign up | `/signup` |
| Login | `/login` |
| Events (register / cancel) | `/events` |
| Organizer dashboard | `/organizer` |
| Reports (joins) | `/reports` |
| Analytics (CTEs, views) | `/analytics` |

## Run locally
1. Run `database/01_schema.sql` to `database/06_seed.sql` in order in the Supabase SQL Editor (see `DB_README.md`).
   Then add `analytics` to Supabase → Project Settings → Data API → Exposed schemas.
2. Copy `.env.example` to `.env.local` and add your Supabase URL and anon key
   (Supabase → Project Settings → API).
3. `npm install`
4. `npm run dev` → open http://localhost:3000

## Make a user organizer
After the user signs up, run in Supabase SQL Editor:
```sql
UPDATE public.users SET role = 'organizer' WHERE email = 'their-email@umt.edu.pk';
```

## Deploy on Vercel
1. Push the code to GitHub (`.env.local` is ignored and is NOT pushed).
2. Vercel → Add New Project → import the GitHub repo.
3. Add environment variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. Deploy, then put the Vercel URL in Supabase → Authentication → URL Configuration → Site URL.
