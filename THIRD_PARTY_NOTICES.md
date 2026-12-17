# Third-party notices

Third-party software and assets retain their respective licenses. This file is an attribution index and does not relicense the repository or the supplied brand artwork.

## React Bits Lanyard

The application includes the official React Bits TypeScript Lanyard implementation by David Haz, from revision `3329f3bde763a37a2a89b24598e9f50fa0d4de3d`.

- Source: <https://github.com/DavidHDev/react-bits/blob/3329f3bde763a37a2a89b24598e9f50fa0d4de3d/src/ts-default/Components/Lanyard/Lanyard.tsx>
- Local implementation: [lanyard-official.tsx](components/people/lanyard-official.tsx)
- License: [original MIT + Commons Clause notice](public/lanyard/license-ZAInjO/LICENSE.txt)

The app adds external flip controls and readiness/failure callbacks. Person-specific badge artwork is generated locally. The upstream simulation and geometry are preserved. Review the original license before redistributing or selling components separately.

## UI controls and dependencies

The shared controls originate from the free [BoardUI](https://www.boardui.com/) registry and use React Aria. Component source attribution is preserved. npm packages, including Next.js, React, React Aria, Three.js, Remix Icon, and Tailwind CSS, retain the license notices distributed with their packages. Exact installed versions are recorded in [package-lock.json](package-lock.json).

## Application fonts

- Bricolage Grotesque: [SIL Open Font License](public/fonts/bricolage-OFL.txt).
- Geist: [SIL Open Font License](public/fonts/geist-OFL.txt).

Fonts are served locally from `public/fonts/`.

## Brand artwork

The supplied iMet identity artwork remains subject to its owner's rights. The original logo kit and usage guide stay in the local `project-resources/` directory and are not distributed in this repository. Only the runtime brand assets are included.
