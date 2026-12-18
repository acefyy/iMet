# iMet

**Keep more than a name.**

A responsive web app for remembering people through the places, introductions, and conversations that make them familiar. Built for Banao Express with Next.js, React, TypeScript, and a modern stationery interface.

## Current preview

The app currently includes:

- A browser-local demo with 18 clearly fictional people and a schema migration for existing saved demo data.
- Local search across saved identity, encounter, and memory details, with highlighted match excerpts, city and tag filters, sorting, favorites, and pagination.
- Reviewed manual capture, person edits, additional memories, deletion, and confirmed reset in demo mode.
- A centered, interactive person badge with details on both sides and a static fallback.
- Phone display, copy fallback, WhatsApp for valid real numbers, and vCard download without memory text.
- Light, dark, and system appearance, local fonts, and responsive layouts.
- Ephemera paper controls for buttons, memory notes, checkboxes, and collection pagination.
- A web app manifest, public offline fallback, and Help and Privacy pages.

Username/password account routes, owner-scoped database handlers, recovery, session controls, export, deletion, and account settings are implemented, but need a configured Neon database and Better Auth environment to verify end to end. This checkout has no live database credentials. Groq extraction and ElevenLabs voice capture are implemented behind server-side keys and durable usage caps, but have only mocked provider verification here. Private image uploads are not yet available. The manual demo does not require service credentials, and it does not send notes to an AI service.

## Run locally

Use Node.js 22 LTS or newer and npm.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Select **Try demo** to explore without an account.

```sh
npm run typecheck
npm run build
npm start
```

`npm start` serves the production build after `npm run build`. Demo changes stay in the current browser and do not sync to another device.

## Repository structure

```text
app/                  Next.js routes and metadata
components/           Shared controls, shell, collection, and lanyard
lib/demo/             Fictional fixtures, search, and browser storage
public/               Runtime fonts, brand assets, icons, and offline shell
styles/               Shared tokens and component styles
utils/                Shared UI utilities
```

## Privacy and configuration

The demo contains authored fictional records and reserved fictional telephone numbers. Search runs locally, and free-text queries are not placed in URLs. The service worker caches public shell assets, not private account pages or API responses.

Environment files and credential formats are ignored. Do not commit provider keys, database URLs, real contact records, recordings, or recovery codes. Future integrations must keep secrets server-side. This preview does not require an `.env` file.
