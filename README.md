# iMet

**Keep more than a name.**

A responsive web app for remembering people through the places, introductions, and conversations that make them familiar. Built for Banao Express with Next.js, React, TypeScript, and a modern stationery interface.

## Current preview

The app includes:

- A browser-local demo with 18 clearly fictional people and migration for existing saved demo data.
- Local search across saved identity, encounter, and memory details, with highlighted excerpts, city and tag filters, sorting, favorites, and pagination.
- Optional Find from memory interpretation that turns a plain-language description into constrained search terms, then shows factual match reasons from the saved records.
- Reviewed manual capture, editable records, additional memories (with per-memory edit and delete in the timeline), deletion, and confirmed demo reset.
- A centered interactive person badge with a static fallback, plus account-only private portraits.
- Phone display, copy fallback, WhatsApp for valid real numbers, and vCard download without memory text.
- Light, dark, and system appearance, local fonts, responsive layouts, and reduced-motion support.
- Vercel Web Analytics page views and sign-up, login and email verification events.
- A web app manifest, install and update prompts, public offline fallback, Help and Privacy pages.

Verified email/password and Google sign-in, owner-scoped database handlers, email password reset, session controls, export, deletion, account settings, demo AI and voice sessions, and private portrait routes are implemented. Accounts and portraits still require production database, auth, and R2 configuration for live verification. Groq extraction, Groq search interpretation, and ElevenLabs voice capture use server-side keys and durable usage caps, but provider calls have only been mock-tested in this checkout. The manual demo requires no service credentials; AI and voice are optional and use a signed, short-lived demo session with small shared and per-session caps when configured.

## Run locally

Use Node.js 22 LTS or newer and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Select **Try demo** to explore without an account.

```sh
npm run typecheck
npm test
npm run build
npm start
```

`npm start` serves the production build after `npm run build`. Demo changes stay in the current browser and do not sync to another device.

## Account and provider setup

Copy `.env.example` to `.env.local` for local configuration. Set only the services you intend to enable. Never use `NEXT_PUBLIC_` for secrets.

| Variable | Purpose | Required when |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection URL | Accounts are enabled |
| `BETTER_AUTH_SECRET` | Better Auth signing secret, at least 32 characters | Accounts are enabled |
| `BETTER_AUTH_URL` | Public app origin, for example `http://localhost:3000` locally and the deployed HTTPS origin in production | Accounts are enabled |
| `GOOGLE_CLIENT_ID` | OAuth client ID for a Web application | Google sign-in |
| `GOOGLE_CLIENT_SECRET` | Secret from the same OAuth client | Google sign-in |
| `RESEND_API_KEY` | Resend API key with permission to send mail | Email signup, verification and password reset |
| `EMAIL_FROM` | Sender on a domain verified in Resend, such as `iMet <accounts@example.com>` | Email signup, verification and password reset |
| `GROQ_API_KEY` | Server-side Groq credential | AI extraction is enabled |
| `ELEVENLABS_API_KEY` | Server-side ElevenLabs credential | Voice transcription is enabled |
| `R2_ACCOUNT_ID` | Cloudflare account identifier for the private S3-compatible endpoint | Private portraits are enabled |
| `R2_ACCESS_KEY_ID` | R2 access key with only the required bucket permissions | Private portraits are enabled |
| `R2_SECRET_ACCESS_KEY` | Matching R2 secret key | Private portraits are enabled |
| `R2_BUCKET_NAME` | Private R2 bucket name | Private portraits are enabled |
| `CRON_SECRET` | Random server-only bearer secret for the scheduled image-cleanup route | Private portraits are enabled |

Model choices and daily usage caps live in `lib/server/config.ts`: `openai/gpt-oss-120b` for Groq extraction and search interpretation, `scribe_v3` for ElevenLabs transcription, and positive daily caps for global, per-account, and anonymous demo usage. Change those values in code and redeploy to adjust them. Demo provider actions require `BETTER_AUTH_SECRET` so the server can sign short-lived demo sessions; without accounts or provider keys, the manual demo and ordinary search still work.

For local accounts, use the development server. Production requires an HTTPS origin. Generate independent values for the auth and cleanup secrets with `openssl rand -hex 32` twice. Voice requests use mono 16 kHz PCM, capped at 60 seconds. A transcription attempt reserves time before sending audio, even if the provider subsequently fails. Portraits accept up to 4 MiB so uploads stay within Vercel Functions' 4.5 MB request body limit.

The app does not include credentials. Verify provider account access, data controls, and allowances before adding the Groq or ElevenLabs keys. Do not assume a free allowance or previously provisioned credits are available.

For accounts, provision PostgreSQL, set `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL`, then apply the schema:

```sh
npm run db:migrate
```

Run migrations against the intended database before deploying application code that depends on them. Do not point a test environment at personal data. `vercel.json` schedules the protected image-cleanup route daily at 03:00 UTC. Vercel sends `Authorization: Bearer $CRON_SECRET` when that environment variable is configured. On another host, schedule an authenticated GET request to `/api/cron/image-cleanup` with the same bearer header.

### Authentication on Vercel

1. Set the server variables above in Project Settings, Environment Variables. Keep the existing database URL and stable signing secret. Set `BETTER_AUTH_URL` to the exact HTTPS origin people visit, without a path. Redirect other domains to that origin. Run `npm run db:migrate` against the intended database before deploying. Migration `0001_account_mail_preferences` adds three email preference columns without changing existing accounts.
2. In Google Auth Platform configure the audience and consent screen. Create a **Web application** OAuth client. Under Authorized redirect URIs add `https://YOUR-DOMAIN/api/auth/callback/google` with your actual domain. For development add `http://localhost:3000/api/auth/callback/google`. Register each staging origin separately. Add test users while the audience is in testing, or publish for public access. Google sign-in creates an account on the first visit and can link to an existing verified email account.
3. In Resend verify the sending domain using its DNS records. Set `EMAIL_FROM` to a sender on that domain. Disable link tracking for authentication emails. Verification and single-use reset links expire after one hour. Google-only accounts use Google for recovery.
4. Redeploy after setting variables. Test registration, verification, login, reset and a second Google sign-in on the configured origin. Without a mail sender, new password accounts and recovery are unavailable. Without Google credentials the Google button is hidden. Never expose credentials through public client variables.

### Account settings and analytics

- Run `npm run db:migrate` with the intended `DATABASE_URL` before releasing the settings update. The Vercel build does not run migrations.
- To change the sender, update `EMAIL_FROM` in Vercel to an address on your verified Resend domain and redeploy. It is shared by the whole site. Verification and password reset receipts are opt-in. Users who have a password and a linked Google account can turn off password reset links. A new email always requires verification.
- For private profile and contact portraits, configure the R2 credentials and `CRON_SECRET` above. The same daily cleanup handles both. Uploads accept JPEG, PNG and WebP up to 4 MiB.
- Enable Web Analytics for the Vercel project. Custom events require a plan that supports them. Look for `Sign up` and `Log in` by method and `Email verification` by result. The app strips query strings, fragments and private person IDs from analytics URLs. A short-lived `imet_event` cookie carries only the outcome until the browser sends it, for at most 60 seconds. It contains no account identifier. No separate analytics endpoint or API key is needed.

## Release checks

Run `npm test`, `npm run typecheck`, `npm run db:generate`, `npm audit`, and `npm run build`. Install Chromium with `npx playwright install chromium`, then run `npm run test:e2e` against that production build. Before launch, verify two disposable accounts on a migrated staging database, provider requests with fictional data, portrait replacement and scheduled cleanup, and install and offline fallback on target devices.

## Repository structure

```text
app/                  Next.js routes and metadata
components/           Shared controls, shell, collection, and lanyard
lib/demo/             Fictional fixtures, search, and browser storage
lib/server/            Database, authentication, providers, and private storage
public/                Runtime fonts, brand assets, icons, and offline shell
styles/                Shared tokens and component styles
e2e/                   Playwright browser tests
tests/                  Vitest and isolated integration tests
```

## Privacy

The demo contains authored fictional records and reserved fictional telephone numbers. Ordinary search runs locally, and free-text queries are not placed in URLs. Page views are counted with Vercel Web Analytics, which Vercel describes as cookieless and aggregate. The service worker caches public shell assets only, not private account pages, API responses, or portraits. See the [Privacy page](app/privacy/page.tsx) for what is sent when an account holder or demo visitor explicitly chooses extraction, memory interpretation, or transcription.
