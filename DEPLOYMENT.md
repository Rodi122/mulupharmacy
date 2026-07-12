# MULUADU PHARMACY — Deployment Guide

This guide walks you through deploying the MULUADU PHARMACY Management System
to the cloud (Vercel + Neon PostgreSQL). You don't need any technical skills
beyond clicking through web dashboards and copying/pasting values.

**Time required:** ~30 minutes  
**Cost:** Free (both Vercel and Neon have free tiers)

---

## What you'll need

Before you start, sign up for these three free accounts (if you don't have
them already):

1. **GitHub** account — https://github.com/signup (where your code lives)
2. **Vercel** account — https://vercel.com/signup (hosting; sign in with GitHub)
3. **Neon** account — https://neon.tech/signup (PostgreSQL database; sign in
   with GitHub or Google)

---

## Step 1 — Push the code to GitHub

The code currently lives on your computer. Vercel deploys from GitHub, so you
need to upload it first.

1. Go to https://github.com/new
2. **Repository name:** `muluadu-pharmacy`
3. **Private** (recommended — this contains business logic)
4. **Do NOT** initialize with README/license/.gitignore (the project already
   has these)
5. Click **Create repository**
6. In the new empty repo page, GitHub shows you "…or push an existing
   repository from the command line." Copy those commands and run them from
   your project folder.

> **IMPORTANT — Before you push:** Open `prisma/schema.prisma` and change line
> 10 from `provider = "sqlite"` to `provider = "postgresql"`. This tells
> Prisma to use PostgreSQL in production instead of SQLite. Save the file.
> Then commit and push.

---

## Step 2 — Create a Neon PostgreSQL database

1. Go to https://console.neon.tech and sign in
2. Click **Create Project**
3. **Name:** `muluadu-pharmacy`
4. **Postgres version:** leave default (17 or latest)
5. **Region:** pick the one closest to your customers (e.g. `AWS Asia Pacific
   (Singapore) - ap-southeast-1` if serving Ethiopian users via regional
   cloud, or `AWS US East` for general use)
6. Click **Create project**
7. On the project dashboard, you'll see a **Connection string** that looks
   like:
   ```
   postgresql://muluadu_owner:abc123xyz@ep-cool-name-123456.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```
8. **Copy this entire string** — you'll paste it into Vercel in Step 3. Keep
   it secret; it's the password to your database.

> **Note:** Neon's free tier includes 0.5 GB of storage and 1 always-on
> compute. That's plenty for a pharmacy. You can upgrade later if needed.

---

## Step 3 — Import the project in Vercel and set environment variables

1. Go to https://vercel.com/new
2. **Import Git Repository** → find `muluadu-pharmacy` → click **Import**
3. **Framework Preset:** Next.js (auto-detected — leave as-is)
4. **Root Directory:** leave as-is (project root)
5. **Build Command:** leave as-is (`npm run build` — the package.json
   `build` script already runs `prisma generate && prisma db push &&
   next build`)
6. **Install Command:** leave as-is
7. Expand the **Environment Variables** section and add these three:

   | Name | Value | Environments |
   |------|-------|--------------|
   | `DATABASE_URL` | _(paste the Neon connection string from Step 2 — must end with `?sslmode=require`)_ | Production, Preview, Development |
   | `SETUP_KEY` | _(any random string you choose, e.g. `muluadu-setup-7f3a9c2e1b`)_ | Production, Preview |
   | `ZAI_API_KEY` | _(see "AI Features" section below — optional)_ | Production |
   | `ZAI_BASE_URL` | `https://api.z.ai/v1` | Production |

8. Click **Deploy**

Vercel will now:
1. Install dependencies
2. Run `prisma generate` (creates the database client)
3. Run `prisma db push --accept-data-loss` (creates all tables in Neon)
4. Run `next build` (compiles the app)
5. Deploy the build to a global CDN

This takes 2-5 minutes. When it's done, you'll see a "Congratulations" page
with your app URL (something like
`https://muluadu-pharmacy.vercel.app`).

---

## Step 4 — Seed the database (one-time)

The database is empty right now (tables exist, but no data). You need to seed
it with the default owner account, demo medicines, categories, etc.

You'll do this with a single HTTP POST request. You don't need any special
software — use one of the methods below.

### Method A: Using your browser's developer console (easiest)

1. Open your deployed app URL in Chrome or Firefox
   (e.g. `https://muluadu-pharmacy.vercel.app`)
2. Press **F12** to open Developer Tools
3. Click the **Console** tab
4. Paste this command (replace `YOUR_SETUP_KEY` with the SETUP_KEY value you
   set in Vercel, and replace the URL with your actual app URL):

   ```javascript
   fetch('/api/setup', {
     method: 'POST',
     headers: { 'Content-Type': 'application/json' },
     body: JSON.stringify({ key: 'YOUR_SETUP_KEY' })
   }).then(r => r.json()).then(console.log)
   ```

5. Press **Enter**. You should see a response like:
   ```json
   {
     "success": true,
     "alreadySetup": false,
     "message": "Database seeded successfully.",
     "counts": { "users": 2, "categories": 8, "suppliers": 4, "medicines": 16, ... }
   }
   ```

### Method B: Using curl (if you have a terminal)

```bash
curl -X POST https://muluadu-pharmacy.vercel.app/api/setup \
  -H "Content-Type: application/json" \
  -d '{"key":"YOUR_SETUP_KEY"}'
```

### Method C: Using an API tester (e.g. Postman, Hoppscotch)

- **Method:** POST
- **URL:** `https://muluadu-pharmacy.vercel.app/api/setup`
- **Body:** JSON `{"key":"YOUR_SETUP_KEY"}`

---

## Step 5 — Login and verify

1. Visit your deployed app URL: `https://muluadu-pharmacy.vercel.app`
2. You should see the MULUADU PHARMACY login page
3. Login with the **Owner** credentials:
   - **Email:** `muluadupharmacy@gmail.com`
   - **Password:** `mulu@122122`
4. The dashboard should load with demo data (medicines, sales, etc.)
5. (Optional) Login as **Admin** to verify RBAC:
   - **Email:** `admin@pharmacy.com`
   - **Password:** `admin123`

---

## Step 6 — Change the default passwords (recommended)

After verifying the app works, change the default passwords for security:

1. Login as Owner
2. You'll need to update passwords directly in the database or via the Users
   management view (Owner can manage users)
3. At minimum, change the admin password from `admin123` to something strong
4. Optionally change the owner password too

---

## AI Features (optional — read carefully)

The app has AI features: Business Summary, Demand Forecast, Reorder
Suggestions, Insights, and an interactive Q&A assistant. **These features
will NOT work out-of-the-box on Vercel** because the underlying
`z-ai-web-dev-sdk` package was designed for the Z.ai sandbox environment and
authenticates via a config file (not environment variables).

### To enable AI features on Vercel:

1. **Get a Z.ai API key:**
   - Visit https://z.ai (or the Z.ai / BigModel platform that issued the SDK)
   - Sign up and create an API key
   - Note: there may be a cost depending on the platform's pricing

2. **Add a config file to your project:**
   - Create a file named `.z-ai-config` in the project root with this content:
     ```json
     {
       "baseUrl": "https://api.z.ai/v1",
       "apiKey": "YOUR_REAL_API_KEY_HERE"
     }
     ```
   - **IMPORTANT:** Add `.z-ai-config` to `.gitignore` so you don't commit
     your API key to GitHub
   - Commit and push

3. **Redeploy** on Vercel (push to main, or click "Redeploy" in the Vercel
   dashboard)

### If you skip this step:

The rest of the app works normally. When you click any AI feature, you'll
see a friendly error message like "AI service temporarily unavailable" — but
nothing breaks.

---

## Troubleshooting

### Build fails with "Prisma: command not found"

Vercel sometimes doesn't install dev dependencies. Make sure `prisma` is in
`dependencies` (not `devDependencies`) in `package.json`. It already is in
this project, so you shouldn't see this error.

### Build fails with "Database connection error"

Check your `DATABASE_URL`:
- It must start with `postgresql://` (not `postgres://`)
- It must end with `?sslmode=require`
- The password must be URL-encoded (no special characters like `@`, `#`,
  `?` in the password — if Neon generated one with special chars, regenerate
  it)

### Build succeeds but app shows "Database not reachable"

- Wait 1-2 minutes after the build completes — Neon's compute may need to
  wake up (free tier sleeps when idle)
- Verify `DATABASE_URL` is set in the Production environment (not just
  Preview)
- Try the GET `/api/setup` endpoint in your browser:
  `https://muluadu-pharmacy.vercel.app/api/setup` — it returns
  `{ "success": true, "needsSetup": true/false, ... }` if the DB is reachable

### Login fails with "Invalid email or password"

You probably haven't seeded the database yet. Go back to Step 4 and run the
setup request. If you did and still can't login:
- Verify the setup response said `success: true, alreadySetup: false`
- Try the GET `/api/setup` endpoint — `needsSetup: false` means the database
  has users

### Setup endpoint returns 403 "Setup key not configured"

You didn't set `SETUP_KEY` in Vercel's environment variables. Go to Vercel →
your project → Settings → Environment Variables → add `SETUP_KEY` with any
random string value → redeploy.

### Setup endpoint returns 403 "Invalid setup key"

The `key` value in your request body doesn't match the `SETUP_KEY`
environment variable. Double-check both values match exactly (case-sensitive,
no trailing spaces).

### AI features show "AI service temporarily unavailable"

This is expected if you didn't configure the Z.ai API key. See the **AI
Features** section above. The rest of the app works fine without AI.

### "Out of memory" or slow responses on free tier

Vercel's free Hobby plan has a 1 GB memory limit per serverless function. The
app should run fine within this limit. If you see memory issues:
- Upgrade to Vercel Pro ($20/month) for 3 GB memory
- Or optimize: reduce the size of the `gatherBusinessContext` query in
  `src/lib/ai-helpers.ts`

### Database gets paused (free tier)

Neon's free tier pauses the database after 5 minutes of inactivity. The first
request after a pause takes 1-3 seconds extra (cold start). This is normal
and free. To avoid it:
- Upgrade to Neon's Pro plan ($19/month) for always-on compute
- Or set up a free cron job (e.g. https://cron-job.org) to ping
  `https://muluadu-pharmacy.vercel.app/api/setup` every 5 minutes — this
  keeps both Vercel and Neon warm

---

## Useful links after deployment

| What | URL |
|------|-----|
| Your app | `https://muluadu-pharmacy.vercel.app` (replace with your actual URL) |
| Setup status check | `https://muluadu-pharmacy.vercel.app/api/setup` (GET — no auth) |
| Vercel dashboard | https://vercel.com/dashboard |
| Neon dashboard | https://console.neon.tech |
| GitHub repo | https://github.com/YOUR_USERNAME/muluadu-pharmacy |

---

## Quick reference — Environment variables

| Variable | Required? | Where to get it |
|----------|-----------|-----------------|
| `DATABASE_URL` | **Yes** | Neon project dashboard (must end with `?sslmode=require`) |
| `SETUP_KEY` | **Yes** | Make up any random string |
| `ZAI_API_KEY` | No (only for AI) | https://z.ai — see AI Features section |
| `ZAI_BASE_URL` | No (only for AI) | `https://api.z.ai/v1` (default) |

---

## Support

If something goes wrong, the most useful first step is to check the Vercel
function logs:
1. Vercel dashboard → your project → **Logs** tab
2. Look for red error lines
3. The error message usually tells you exactly what's wrong

Good luck! 🎉
