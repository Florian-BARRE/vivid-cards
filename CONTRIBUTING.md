# Contributing

## Layout

```
src/
  vivid-cards.ts        Entry point: imports every card, logs the version.
  core/                 Home Assistant plumbing, no UI.
    hass-types.ts       Local subset of the frontend types.
    entities.ts         Groups, device siblings, states.
    actions.ts          Service calls and HA events (more-info, haptics).
    action-handler.ts   Tap, hold and double tap actions (HA syntax plus details).
    request.ts          Requests to Home Assistant, sent and logged in one place.
    log.ts              Failures go to the browser console, with one prefix.
    history.ts          History and statistics fetching, integration (pure math).
    watched.ts          Render only when a watched entity changed.
    color.ts, glow.ts   Light colors and badge tones (pure functions).
    light.ts            Color and temperature capabilities of a light.
    badges.ts           What an entity badge shows.
    naming.ts           Sibling name shortening.
    icons.ts            Resting (outline or crossed-out) variants of icons.
    ha-elements.ts      Loads Home Assistant's form elements for the editors.
    register.ts         Custom element and card picker registration.
    pilot/              Vivid Pilot's entities, found by their two attributes.
    slots/              What a card expects (a room's lights, a group's members):
                        from Vivid Pilot, adjusted, or picked by hand.
  integrations/         Knowledge about specific integrations (WLED, power).
  components/           Reusable elements shared by every card (vivid-*): chips,
                        tiles, header, dialog, popover, color bar, power chart,
                        WLED panel, range slider with ordered thumbs.
    editor/             Shared parts of the visual editors (form editor, slot rows).
  energy/               Shared by the electricity cards and badges: tariff, cycles,
                        data loading, views, the base card and its editor.
  cards/<card>/         One folder per card: config, model, editor, elements.
  cards/house-3d/       Its `scene/` and `package/` (three.js) are loaded on demand,
                        from a second file: they share only types with the rest.
  badges/<badge>/       One folder per badge, same structure as a card.
  i18n/                 Interface strings (en, fr).
dev/                    Preview pages (cards, editors, badges, lamps) and the simulated
                        Home Assistant.
tests/                  Vitest tests: behaviour tests at the path of what they test,
  structure/            the structure guards and their frozen lists (ratchet/),
  support/              shared test code and fixtures.
```

Imports go down only (a card never imports another card): the layers, how a
card works and the contract with Vivid Pilot are in
[docs/architecture.md](docs/architecture.md).

## Principles

- **A card is a pure model plus a view.** `model.ts` turns `hass` and the
  resolved config into plain data and is unit tested; elements only render it.
- **Discover, do not ask.** Read the entity and device registries
  (`hass.entities`, `hass.devices`) before adding a config option. Match
  integration entities by `platform` and `translation_key`, never by name.
- **Render only on relevant changes.** Every model exposes the entities it reads
  (`watched`); `shouldUpdate` ignores other state changes.
- **Validate config in one place.** `resolveConfig` applies defaults and throws
  readable errors; elements consume the resolved config only.
- **Stay theme aware.** Use Home Assistant theme variables and the tokens in
  `components/shared-styles.ts`; respect `prefers-reduced-motion`.
- **No decorators.** Elements declare `static properties` and `declare` their
  fields, which keeps the toolchain simple.
- **Fail softly, log once.** A request to Home Assistant goes through
  `requestHass` (`core/request.ts`), which logs a failure to the console and
  throws a `RequestError`; any other error a card catches is logged with
  `logFailure` (`core/log.ts`). The element then shows a translated message or
  goes without that part, never the text of an error.
- **Small files that introduce themselves.** A file starts with a
  `====== Code Summary ======` comment and holds 400 lines at most; the
  structure guards hold the line for new code (older files are listed in
  `tests/structure/ratchet/` and leave the list when they are brought back).

## Adding a card

1. Create `src/cards/<name>/` with `config.ts`, `model.ts`, the element
   `vivid-<name>.ts` (registered with `defineElement` and `registerCard`) and
   its editor `vivid-<name>-editor.ts`, returned by `getConfigElement()`. Keep
   config edits as pure functions (`editor-model.ts`) and wait for `ha-form`
   with `ensureHaForm()`.
2. Import it from `src/vivid-cards.ts`.
3. Extend `dev/mock-hass.ts`, mount the card in `dev/main.ts` and the editor in
   `dev/editor.ts` (`dev/ha-stubs.ts` stands in for `ha-form`).
4. Test the model and the editor helpers in `tests/cards/<name>/`, at the
   path of the file tested.
5. Add its strings in English and in French (`src/i18n/`, the picker entry in
   `src/i18n/picker.ts`).
6. Document it: a page `docs/cards/<name>.md`, a line in `docs/README.md` and
   in the README, an entry in the changelog.

A badge follows the same steps in `src/badges/<name>/`, registered with
`registerBadge` (`window.customBadges`) and previewed in `dev/badges.ts`. Status
badges extend `VividBadge` (`src/badges/base/`), which owns the pill, the
gestures, the details popover and the look; a badge only provides a pure
`model.ts`, a `BadgeView`, its detail rows and an editor spec for the shared
`vivid-badge-editor`.

## Releasing

Bump `version` in `package.json` and add the changelog entry, then merge into
`main`: the **Auto release** workflow creates the release and attaches the
bundle. Merge only what was reviewed, since a version bump on `main` publishes.

## Conventions

- Code, comments and commit messages in English.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/):
  `feat(led-group): …`, `fix(core): …`, `docs: …`, `chore: …`.
- `npm run check` must pass before pushing; CI runs the same command.
- The repository is public: preview data, tests and documentation use made-up
  names, ids, prices, hours, dates and amounts, never real ones.
