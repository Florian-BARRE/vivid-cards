<p align="center">
  <img src="../assets/headers/development.jpg" alt="Development" width="100%" />
</p>

<sub><a href="../../README.md">Vivid Cards</a> › <a href="../README.md">Documentation</a> › <a href="../README.md#guides">Guides</a> › Development</sub>

# Development

Requires Node.js 22.12 or newer.

```bash
npm install
npm run dev      # preview page with a simulated Home Assistant
npm run check    # format, lint, typecheck, tests and build
npm run build    # dist/vivid-cards.js and the 3D part loaded on demand
```

The preview pages run the cards against an in-memory Home Assistant (three
WLED strips with presets, diagnostics and history, two tunable white spots), so you can work on the UI without a
server: `/dev/` for the cards, `/dev/editor.html` for the visual editor in
several situations, `/dev/lamps.html` for the lamp card, `/dev/house-3d.html`
for the 3D house card and its made-up demonstration package (`npm run demo:house`
writes it again). The DIY devices have
their own simulated firmware: `/dev/ambilight.html`, `/dev/hyperhdr.html` and
`/dev/air-station.html` (add `?details&tab=…` to open the details on a tab,
`?editor` for the visual editor, `?lang=fr`, `?theme=light`).

## Tests and structure guards

`npm test` runs the behaviour tests (models, configs, editor helpers; no DOM)
and the structure guards of `tests/structure/`: imports follow the layers, a
source file has its header and stays under 400 lines. What predates a rule is
frozen in `tests/structure/ratchet/`; once a file follows the rule again,
`npm run ratchet` rewrites the lists and the shorter one is committed. The
layers and the rules are in [the architecture page](../architecture.md).

## Testing on your Home Assistant

1. Copy `.env.example` to `.env.local` and set `VIVID_DEPLOY_DIR` to your
   `config/www/vivid-cards` folder (a Samba share works).
2. Run `npm run deploy`: it builds and copies the bundle there (`vivid-cards.js`
   and the file it loads on demand, which must stay beside it).
3. Point your dashboard resource to `/local/vivid-cards/vivid-cards.js` and bump
   its `?v=` query after each deploy so browsers reload it.

## Releasing

1. Update `version` in `package.json` and the changelog.
2. Merge into `main`. The **Auto release** workflow sees a version without a
   tag: it checks the code, builds it, creates the release `vX.Y.Z` with the
   changelog entry as notes and attaches every `.js` file of `dist/`, which HACS
   installs.

A version such as `0.12.0-beta.1` is published as a **pre-release**: HACS
offers it only with "Show beta versions" turned on, so betas can be tested
from HACS before the final version.

This workflow is the only way a version is published, and it publishes
nothing unless the checks pass. A release drafted by hand on GitHub gets no
bundle: bump the version instead.

See [CONTRIBUTING.md](../../CONTRIBUTING.md) for the architecture and conventions.
