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
- Vercel Web Analytics page-view counting in the root layout.
- A web app manifest, install and update prompts, public offline fallback, Help and Privacy pages.

Username/password account routes, owner-scoped database handlers, recovery, session controls, export, deletion, account settings, demo AI and voice sessions, and private portrait routes are implemented. Accounts and portraits still require production database, auth, and R2 configuration for live verification. Groq extraction, Groq search interpretation, and ElevenLabs voice capture use server-side keys and durable usage caps, but provider calls have only been mock-tested in this checkout. The manual demo requires no service credentials; AI and voice are optional and use a signed, short-lived demo session with small shared and per-session caps when configured.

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
