# iMet

**Keep more than a name.**

A responsive web app for remembering people through the places, introductions, and conversations that make them familiar. Built for Banao Express with Next.js, React, TypeScript, and a modern stationery interface.

## Current preview

The app currently includes:

- A browser-local demo with 18 clearly fictional people.
- Search across saved names, places, roles, tags, and memories, with highlighted match excerpts.
- Favorites and sorting, with local persistence and a confirmed demo reset.
- Person details with the official React Bits Lanyard, flip and pause controls, and a static fallback.
- Light, dark, and system appearance, local fonts, and responsive layouts.
- A web app manifest, public offline fallback, and Help and Privacy pages.

Username/password accounts, cloud persistence, adding and editing people, AI extraction, and voice capture are planned. Their current destinations explain the limitation. No provider credentials are needed to run this preview, and no notes are sent to an AI service.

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

The application stays at the repository root. Product specifications, design sources, the original logo kit, and the separate explainer project stay in the local, Git-ignored `project-resources/` directory. They are not included in this repository. Required runtime assets and their license notices are included under `public/`.

[AGENTS.md](AGENTS.md) contains project contribution standards. Its references to planning documents apply to workspaces that also have the local resource directory. The intended release scope extends beyond the current preview described above. Generated exports, review captures, archives, caches, local agent files, and dependencies are not committed.

## Privacy and configuration

The demo contains authored fictional records and reserved fictional telephone numbers. Search runs locally, and free-text queries are not placed in URLs. The service worker caches public shell assets, not private account pages or API responses.

Environment files and credential formats are ignored. Do not commit provider keys, database URLs, real contact records, recordings, or recovery codes. Future integrations must keep secrets server-side. This preview does not require an `.env` file.

## Third-party materials

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for component, font, and supporting asset attribution. React Bits carries an MIT + Commons Clause license; its original notice is included. A public repository does not change the licenses or ownership of the supplied identity assets and third-party material.
