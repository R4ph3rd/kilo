# Figma design system file and Storybook route

Human request (2026-12-29): « un fichier figma complet du design system kilo : composants, styles, variants, tokens » and « accéder aux composants avec storybook depuis une route de l'app ».

Human answers:
- The Figma connector cannot reach its host from this session, so the file is built by **a Figma plugin committed in the repo**, run once in Figma Desktop and re-runnable after each change to the design system.
- Storybook is served by **the Kilo server at `/storybook/`**, next to `/boutique/`.

Branch `kilo/figma-storybook`. Release: the server change ships in the next release (0.1.2) once the human asks for it; 0.1.1 is still waiting for the human's go-ahead.

| Task | Agent | Model | Scope |
| --- | --- | --- | --- |
| K-DSY-038 | design-system-agent | sonnet | Figma plugin and its generator in `packages/design-system/figma/` |
| K-PLT-150 | backend-builder | sonnet | server serves the built Storybook at `/storybook/`; packaging includes it |

Rules:
- No new dependency (human gate). That includes `@figma/plugin-typings`: the plugin is written in plain JavaScript, with JSDoc types if wanted.
- The design system stays the only source: the plugin data is generated from `tokens.json` and the components' stories, never hand-written values.
