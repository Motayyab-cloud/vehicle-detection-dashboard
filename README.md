# Vehicle Detection Dashboard

A responsive, read-only React, TypeScript, Vite, and Supabase dashboard for `public.runs` and `public.sightings`, with vehicle sightings, plate recognition, detection runs, and analytics.

## Features

- Shows exact run and sighting totals, recognized plate count, and vehicle types.
- Displays the latest 100 runs and sightings in searchable tables.
- Polls for updates every second while the browser tab is visible.
- Surfaces Supabase permission, RLS, network, and configuration errors.
- Does not create, update, or delete database records.

## Run locally

```sh
npm install
npm run dev
```

Set these browser-safe Supabase values in `.env.local` and restart Vite:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

The Supabase JavaScript client uses the project HTTPS URL and publishable key through the Supabase API. A PostgreSQL connection string contains a database password and must not be used in a browser bundle. Do not put database passwords, service-role keys, or other secrets in `VITE_*` variables or source files. `.env.local` is ignored by Git.

## Data access

The browser uses the publishable key as the Supabase `anon` role. If you want public read access to all rows in both tables, an authorized project owner can run this SQL in the Supabase SQL editor:

```sql
grant usage on schema public to anon;
grant select on table public.runs, public.sightings to anon;

alter table public.runs enable row level security;
alter table public.sightings enable row level security;

create policy "roadwatch_public_read_runs"
  on public.runs for select to anon using (true);

create policy "roadwatch_public_read_sightings"
  on public.sightings for select to anon using (true);
```

These policies expose all rows—including plate data—to anyone with access to the app. Review existing policies and use public access only if that is intended. The dashboard does not change Supabase permissions or schema; without the required grants and RLS policies it displays the actual Supabase error.

## Build

```sh
npm run build
```
