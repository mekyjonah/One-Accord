# Newlife Choir app

React + Vite web app. Data in Supabase (free plan). Runs in demo mode (data saved in the browser) when no Supabase keys are set.

## Setup
1. Supabase: new project → SQL Editor → run `supabase/schema.sql`.
2. Authentication → Providers → Email: turn off "Confirm email". Authentication → Users → Add user (twice):
   - admin@newlife-choir.app with the admin password
   - choir@newlife-choir.app with the shared choir password
3. Copy Project URL and anon public key into `.env` (see `.env.example`).
4. `npm install && npm run build`, then host `dist/` (GitHub Pages, Netlify or Vercel, all free).

## Song sheet format
Numbers or chords on the line above the words, ( ) = landing chords, one blank line = new part,
`[Chorus]` names a part, `> text` = translation (hidden in Band view), `#` at line start = new section.
