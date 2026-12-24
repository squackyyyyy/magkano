# Magkano

A private, mobile-first PWA for logging what you spend. Tap +, type an amount, pick a category, done.
It shows each month's total, today's spending, a day-by-day list and where the money went by category.
Tag expenses (a trip, an event) to see everything that tag cost, across months.

Anyone with the link can sign in with Google; everyone sees only their own expenses. Same stack and design as the debt
ledger: Next.js (App Router), Auth.js,
Drizzle ORM and Neon Postgres, a Spectrum 2-style UI in Source Sans 3, light/dark/system themes,
installable; deploys to Vercel. Not indexed by search engines.

## Setup

### 1. Database (Neon)

Create a **new** Neon database or project. Don't reuse the debt ledger's: both apps have `users` and `expenses` tables.
Then run the migrations (or paste each `drizzle/*.sql`, in order, into the Neon SQL Editor):

```bash
npm install
DATABASE_URL="<Neon connection string>" npx drizzle-kit migrate
```

### 2. Google OAuth client

In Google Cloud Console -> **APIs & Services -> Credentials**, create an OAuth client ID (**Web application**), or add
to the debt ledger's client, with these authorized redirect URIs:

- `http://localhost:3000/api/auth/callback/google`
- `https://<your-vercel-domain>/api/auth/callback/google`

If Google tells a friend "Access blocked", open **Google Auth Platform -> Audience** and choose **Publish app**. Magkano only
asks for name, email and profile picture, which needs no review by Google.

### 3. Deploy to Vercel

Import this repository in Vercel, add these environment variables and deploy. Then add the production callback URL (step 2).

| Name | What |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection string |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | from step 2 |

## Good to know

- Amounts are whole cents in one currency, set in `src/lib/currency.ts` (PHP).
- Categories live in `src/lib/categories.ts`, their icons in `src/components/CategoryIcon.tsx`. Adding one needs no migration.
- An expense has at most one tag. Case and extra spaces don't matter: a tag keeps the spelling already in use.
- Settings → Export expenses saves everything, one month or one tag as CSV or Excel (`src/lib/export.ts`). The file is
  made on the device from the signed-in account's expenses, so it needs internet. Phones get the share sheet.
- Share to socials (a tag's screen, and Settings) makes an image for a story (9:16) or a post (4:5), transparent or over
  a photo that never leaves the device (`src/lib/share-image.ts`). A website can't open Instagram or Facebook itself:
  that takes a native app, so the phone's share sheet does it.
- "Today" and "this month" follow the device's time zone. Future dates are refused.

- Nobody sees anyone else's expenses in the app, but whoever runs the database can read everything in it.
- You stay signed in as long as you open the app at least once every 30 days. Each visit starts the 30 days again.
- Works offline once you've opened it with internet and signed in: you see everything as of the last sync, and new
  expenses wait on the phone until the app is open with internet again. Changing an expense that's already synced
  needs internet. Unsent expenses exist only on that phone, so don't delete the app or its data before they've synced.

## How offline works

- Every new expense goes through a queue in `localStorage` (`src/lib/offline.ts`), online too, and is sent to
  `/api/offline` (`src/lib/sync.ts`). The phone picks its id, so sending it again after a lost answer never adds it twice.
- Queued expenses and the copy are marked with whose they are, and the server refuses a sync meant for another account. So
  two people can use one phone: each sees and sends only their own.
- When `/` can't load, the service worker shows `/offline`: the same screen, fed from a copy of the expenses that is
  updated on every sync. Reaching the sign-in page clears that copy but keeps unsent expenses.
- Opening the app shows a loading skeleton at once, before the server answers: the service worker answers `/` with that same
  stored `/offline` page, which then loads `/?live=1`, the real page (`src/lib/opening.ts`).
- `public/sw.js` keeps the `/offline` page up to date by itself. Bump its `CACHE` name when an icon or `offline.html` changes.

## Updating

When an update adds a file to `drizzle/`, apply it to Neon **before** deploying, the same way as in step 1.

## Local development

No Neon or Google needed: use an in-process PGlite database and a fake login (both refused in production).

```bash
DATABASE_URL=pglite:memory AUTH_SECRET=dev-only-secret \
  E2E_ALLOW_FAKE=1 E2E_FAKE_USER=me@example.test npm run dev
```

`DATABASE_URL=pglite:<directory>` keeps the data between restarts. Migrations in `drizzle/` are applied automatically.

## Checks

```bash
npm test                 # unit tests
npx tsc --noEmit         # types
npm run lint
DATABASE_URL=pglite:memory npm run build
NODE_PATH=$(npm root -g) node scripts/e2e/expenses.cjs   # browser flow (needs Playwright installed globally)
NODE_PATH=$(npm root -g) node scripts/e2e/offline.cjs    # same, for logging offline and syncing
NODE_PATH=$(npm root -g) node scripts/e2e/opening.cjs    # same, for the loading skeleton on a slow connection
NODE_PATH=$(npm root -g) node scripts/e2e/accounts.cjs   # same, for two people sharing a phone
NODE_PATH=$(npm root -g) node scripts/e2e/export.cjs     # same, for exporting
npm run check:pwa        # PWA check against a running production server (BASE_URL, default http://localhost:3000)
```
