# Roadwatch dashboard

A minimal, read-only React, TypeScript, Vite, and Supabase dashboard for `public.runs` and `public.sightings`.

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

The Supabase JavaScript client uses the project HTTPS URL and publishable key through the Supabase API. A `postgresql://` connection string contains a database password and is for trusted server-side tools; it cannot safely be used in a browser bundle. Do not put database passwords, service-role keys, or other secrets in `VITE_*` variables or source files. `.env.local` is ignored by Git.

## Data access

The dashboard performs read-only queries. It shows exact table counts, the latest 100 runs and sightings, and the number of sightings with a non-null plate text or normalized plate value. Vehicle types are summarized from the latest 100 sightings. Search filters the active Runs or Sightings tab. Supabase Realtime subscriptions refresh the dashboard when rows are inserted, updated, or deleted; a one-second polling fallback keeps the list current if Realtime is unavailable. **Refresh now** remains available as a manual fallback.

Enable Realtime for both `public.runs` and `public.sightings` in the Supabase project's `supabase_realtime` publication (or each table's Realtime settings). The browser client also needs the appropriate `SELECT` grant and RLS policy to receive row-change events. If Realtime is unavailable, the dashboard indicates that it is using the polling fallback.

Supabase permission, RLS, network, and configuration errors are displayed as returned; the app does not change database permissions or records. If access is denied, configure the intended read access in Supabase yourself. No tables or schema are created or modified by this app.

## Build

```sh
npm run build
```
