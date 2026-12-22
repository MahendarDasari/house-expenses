# House Expenses

A small, phone-first web app to track every rupee spent building the house: contractors with agreed amounts and advances, general expenses by category, receipt photos, voice entry, budget, and Excel export. Built from the PRD; runs entirely on free tiers (₹0/month).

**Stack:** Next.js (React, TypeScript) on Vercel Hobby · Supabase Free (Postgres + Auth + Storage) · GitHub Actions for keep-alive and weekly backups. Voice uses the browser's built-in speech recognition (free).

## One-time setup (about 20 minutes, no credit card)

### 1. Supabase (database, sign-in, photo storage)
1. Sign up at https://supabase.com (Continue with GitHub is easiest) and click **New project**. Pick region **Mumbai (ap-south-1)**, set a database password and save it somewhere safe.
2. When it's ready, open **SQL Editor → New query**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. It should say "Success".
3. Open **Project Settings → API Keys** and copy the **Publishable key** (`sb_publishable_…`). From the project home page copy the **Project URL** (`https://xxxx.supabase.co`).

### 2. Vercel (hosting)
1. Sign up at https://vercel.com with GitHub (Hobby plan, free).
2. **Add New → Project →** import this repository.
3. Under **Environment Variables** add:
   - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the Publishable key
4. Click **Deploy**. You get an address like `https://our-house.vercel.app` (you can rename it under Settings → Domains).

### 3. Tell Supabase the app's address
In Supabase **Authentication → URL Configuration**:
- **Site URL**: your Vercel address, e.g. `https://our-house.vercel.app`
- **Redirect URLs**: add the same address.

Email sign-in links now work. (Supabase's built-in email allows a few sign-in emails per hour, which is plenty for a family.)

### 4. Optional: "Continue with Google"
1. In https://console.cloud.google.com create an OAuth client (type *Web application*). Authorised redirect URI: `https://xxxx.supabase.co/auth/v1/callback`.
2. In Supabase **Authentication → Sign In / Providers → Google**, enable it and paste the client ID and secret.
3. In Vercel add the environment variable `NEXT_PUBLIC_GOOGLE_SIGNIN` = `true` and redeploy. The Google button only appears after this.

### 5. Keep it awake and backed up (GitHub Actions, free)
In the GitHub repo **Settings → Secrets and variables → Actions**, add:
- `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (same values as above): pings the database every 3 days so the free project never pauses.
- `SUPABASE_SECRET_KEY` (optional, Supabase → API Keys → Secret key): lets the same job clear entries deleted more than 30 days ago.
- `SUPABASE_DB_URL`: Supabase → **Connect → Session pooler** connection string with your password filled in. Used by the weekly backup, which saves `backup.sql` to the `backups` branch every Sunday night.

Run each workflow once by hand from the **Actions** tab to check it's green.

## Updating an existing database

New features sometimes need a database change. Each one is a file in `supabase/migrations/`. Run it once: Supabase → **SQL Editor** → **New query** → paste the file → **Run**. The files are safe to run twice and don't touch existing entries. Until you run one, the app keeps working and hides the features that need it (Settings shows a reminder to the owner).

- `002_site_features.sql`: shops and credit, payment stages, per sq ft contracts, quantity × rate, split bills, and six more categories (borewell, permissions, connections, daily labour, centring, architect).

- `003_dashboard.sql`: construction phases and material counts for the Dashboard. Run 002 first.

`supabase/schema.sql` already includes every migration, so a brand-new project only needs that file.

## First use
1. Open the app, tap **Create account**, enter your email and a password, and open the one-time confirmation email. After that you only sign in with email + password, and the phone stays signed in. Then create the house. You are the **owner**.
2. **Settings → Family members → Invite** your cousin's email. They open the same link, tap **Create account** with that email, and see the house.
3. **Install on the phone:** open the link in Chrome on Android, then Settings → **Install**, or Chrome menu ⋮ → *Install app*. On iPhone: Safari → Share → *Add to Home Screen*. No Play Store needed.
4. **More than one building:** Settings → Houses → **Add another house**. Each house has its own budget, contractors, entries and members; switch with the house name at the top of Home.
5. Add contractors on the **Contractors** tab with their agreed amount. Record advances from a contractor's page, or tap **+ / Speak** anywhere.

Voice examples: "Today paid mason Ramesh five thousand advance by UPI", "Yesterday bought 50 bags cement for 21,500 from Lakshmi Traders by cash", "On 5th December final payment to Suresh 1.2 lakh by NEFT". The form is filled for you to check; nothing saves until you tap Save. Voice works in Chrome on Android and Safari on iPhone.

**Telugu.** Settings → Language switches every screen between English and తెలుగు. On the add screen, *Voice language* picks Telugu or English speech. Telugu examples: "ఈరోజు మేస్త్రి రమేష్‌కి ఐదు వేలు అడ్వాన్స్ యూపీఐ లో ఇచ్చాను", "నిన్న లక్ష్మీ ట్రేడర్స్ దగ్గర సిమెంట్ ఇరవై వేలు నగదు", "15వ తేదీ సురేష్ కి ఫైనల్ పేమెంట్ ముప్పై వేలు ఫోన్ పే". Mixed Telugu and English works too. Names typed in English (Ramesh) match names spoken in Telugu (రమేష్). The Telugu keyword list lives in `src/lib/telugu.ts`.

## Dashboard
The **Dashboard** tab answers four questions: where the money went (by month, category, material vs work), what each construction phase costs against its estimate, how much money and material the coming months need, and what is left on site. Settings moved to the gear on Home.

- **Phases:** the owner picks the current phase, start date, built-up area and budget once. Entries join the phase that was running on their date; an entry can be moved to another phase by hand. Tap **This phase is finished** when a phase ends. A late phase pushes the later ones.
- **Estimates:** phase shares and material quantities start from published rules of thumb for Indian RCC houses (see the comments in `src/lib/analytics.ts`) and can be overridden per phase. They are for planning, not for ordering.
- **Stock:** record purchases with a quantity, then tap **Count now** about once a week. Daily use comes from the difference between counts.

## Who can do what
| | Owner | Member | Viewer |
|---|---|---|---|
| See everything, export | ✓ | ✓ | ✓ |
| Add entries, edit/delete own | ✓ | ✓ | |
| Edit/delete anyone's entry, restore deleted | ✓ | | |
| Count material on site | ✓ | ✓ | |
| Budget, phases, categories, contractors, members | ✓ | | |

These rules are enforced in the database (row-level security), not only in the screens.

## Development
```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev                  # http://localhost:3000
npm test                     # unit tests: voice parser, totals, formatting
npm run lint && npm run build
```

Code map: `src/lib/voice-parse.ts` (speech → fields), `src/lib/totals.ts` (balances, budget), `src/lib/analytics.ts` (dashboard maths), `src/lib/data.ts` (Supabase calls), `src/components/screens/*` (the five screens), `supabase/schema.sql` (tables, access rules, storage).

## Free-tier limits that matter
Supabase Free: 500 MB database (years of entries ≈ 10 MB), 1 GB file storage (≈ 3,000+ compressed receipt photos; photos are shrunk to ~300 KB on the phone before upload). Vercel Hobby: personal, non-commercial use, which a family app is.
