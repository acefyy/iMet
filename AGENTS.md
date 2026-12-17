# iMet project standards

## Goal

Aim for first place at Banao Express. Treat this as a serious product submission with professional engineering, distinctive design, and a polished judge experience. Winning is the objective, not a guaranteed outcome or a marketing claim.

## Read before working

- Read `project-resources/PRODUCT.md` for requirements and constraints.
- Read `project-resources/DESIGN.md` first for the consolidated UI/UX implementation baseline. It resolves older layout conflicts; the supplied logo guide still controls identity assets.
- Read `project-resources/docs/UI-UX-SPEC.md` for the detailed visual system, components, flows, and states.
- Read `project-resources/docs/INTERFACE-PROPOSAL.md` for the reviewed layout direction and stationery treatments. Preserve the user's latest refinements when translating the study into production components.
- Read `project-resources/docs/BUILD-PLAN.md` for architecture, event timing, integrations, and release checks.
- Read `project-resources/docs/brand-guidelines.md` and `project-resources/logo concept/small-talk-logo-kit/guidelines/usage-guide.md` before using brand assets. The supplied kit controls logo usage, brand colors, and typography where older proposals differ. Its mockups do not approve exact UI layouts. Small talk is a concept label, not the chosen product name.
- Preserve the user's decisions: iMet is the final product name; Neon, username/password accounts, demo mode, ElevenLabs credits, no additional paid language-model inference, and the React Bits Lanyard remain selected. Follow the documented event build window. The user reports services provisioned; credentials, access, and entitlements still need verification. Live anonymous demo AI and transcription are approved within the build plan's caps.

## Engineering

- AI assistance does not lower the quality bar. Review generated code for correctness, security, maintainability, accessibility, and consistency before accepting it.
- Use strict TypeScript, clear names, focused modules, shared domain rules, and the simplest architecture that meets the requirements. Avoid speculative frameworks, duplicate helpers, giant components, unexplained casts, and suppressed errors.
- Use maintained libraries for controls, authentication, validation, and other established infrastructure. Verify actual APIs and compatible versions rather than inventing capabilities.
- Build working integrations with real persistence, ownership checks, validation, retries where safe, and explicit failure states. Do not ship placeholder actions, fabricated success, hardcoded personal records outside labeled demo fixtures, or secrets in client code.
- Work step by step through manageable, complete flows. Before advancing, verify each flow's behavior, important errors, and rendered phone/desktop layouts in light and dark appearances. Report any unverified behavior plainly.
- Keep code comments useful: explain a non-obvious constraint or decision. Avoid generated narration, redundant documentation, and unnecessary abstractions.

## Design and writing

- Make the product feel deliberately designed for remembering people. Avoid generic AI dashboard styling, stock section patterns, decorative metrics, excessive gradients, repetitive cards, and filler copy.
- Carry one consistent token system and BoardUI control family, built on React Aria, through every screen and state. Verify the registry APIs and use free library components rather than rebuilding controls or assuming paid templates. Use Remix Icon (`@remixicon/react`); do not use Lucide. Preserve the brand fonts, colors, layout, focus, touch targets, and reduced-motion rules over library defaults. Give the lanyard its signature role while preserving familiar controls.
- Preserve the user's selected Modern stationery direction: playful paper layers, polished directional shadows, and sticky notes carrying actual memories. Keep forms and navigation precise and readable; use the UI/UX specification's material and elevation rules.
- Stationery describes the overall visual language, not a sticky note attached to every person. Use marker highlights, folder tabs, paper labels, layered sheets, selective tape/clip details, and a few meaningful arrows across the UI. Reserve sticky notes for relevant moments such as a key memory in person detail. Keep the collection readable and expressive without repeated note objects. The latest preview preferences are 18px badge spacing and 10px badge corner radius.
- Inspect the actual rendered UI on phone and desktop, in light and dark appearances. Polish typography, spacing, long content, focus, loading, empty states, errors, reduced motion, and touch behavior.
- Write plain, natural, specific copy. Avoid jargon, difficult wording, and generated-sounding filler. Do not invent testimonials, accuracy claims, usage counts, or competition results.
- Do not use em dashes in user-facing copy, documentation, code comments, or chat responses. Use a period, comma, colon, parentheses, or a rewritten sentence.

## Completion

Professional grade means the core flow works reliably, the implementation is understandable, the design is coherent, and the deployed judge demo is immediately usable. A visually impressive screenshot alone is insufficient. Follow the build plan's release checks and preserve the event's build-window rules.

