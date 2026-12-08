# Attendly

Staff attendance app: React + Vite, Supabase (database, auth, edge functions), Cloudflare Pages. Installable as a phone app (PWA).

## Run on your computer
1. Install Node 20+. In this folder run `npm install`.
2. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable key, never the service_role key).
3. `npm run dev` and open the address shown.

## Database (already applied to your project)
`supabase/migrations/001`, `002`, `003` run in order. The two edge functions in `supabase/functions` (`mark-attendance`, `admin-actions`) are already deployed; redeploy with `supabase functions deploy <name>` only if you change them.

## Deploy on Cloudflare Pages
Connect the GitHub repo. Build command `npm run build`, output folder `dist`, environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
Then in Supabase, Authentication, URL Configuration: set Site URL to your Cloudflare address.

## Notes
- Employees get a temporary password and a 6-digit PIN when you add them; both are shown once.
- Holidays: Leave and holidays, Holidays tab, Import CSV or Excel (template included).
- Turn on two-step sign-in for admins in Settings.
