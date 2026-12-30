<sub><a href="../README.md">Vivid Cards</a> › <a href="README.md">Documentation</a> › Architecture</sub>

# Architecture

> The target the code follows, and the reference of the structure guards
> (`tests/structure/`). A change that makes this page false updates it in the
> same pull request.

Vivid Cards is one JavaScript bundle (`dist/vivid-cards.js`) that Home
Assistant loads as a dashboard resource. It has no server and no storage:
everything it shows comes from the `hass` object Home Assistant gives each
element, and everything it does is a Home Assistant service call. The one
exception is the 3D house card, which also reads a file the user keeps on
Home Assistant (its house package).

## The part loaded on demand

The 3D house card needs three.js, several times the size of everything else.
Its 3D part (`src/cards/house-3d/scene/` and `package/`) is built as a second
file, `dist/vivid-cards-house-viewer-<hash>.js`, that the card loads with
`import()` the first time one is on screen: the other cards never pay for it.
The release and `npm run deploy` publish both files side by side, and HACS
installs every `.js` file of a release.

That part imports nothing of the rest of `src/` except types: a module shared
with the bundle would make the second file load the bundle again, under
another address, and register every card twice. Nothing outside it imports
three.js or the zip reader. `tests/structure/imports/lazy-house-viewer.test.ts`
checks both.

## Layers and the direction of dependencies

Imports go down only. `tests/structure/imports/layers.test.ts` checks it.

| Layer                    | Holds                                                                                                                                                         | May import                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `src/vivid-cards.ts`     | The entry point: imports every card and badge, logs the version. Nothing else.                                                                                | everything                       |
| `src/cards/<card>/`      | One card: `config.ts` (the only place its options are checked), `model.ts` (pure, tested), the element, its details and its editor.                           | every layer below                |
| `src/badges/<badge>/`    | One badge, same shape as a card. Status badges extend `src/badges/base/`.                                                                                     | every layer below, `badges/base` |
| `src/energy/`            | What the electricity cards and badges share: tariff, billing cycles, data loading, views, the base card and editor.                                           | `components` and below           |
| `src/components/`        | Elements shared by every card (`vivid-*`: tiles, dialog, popover, charts, sliders) and, in `editor/`, the shared parts of the visual editors.                 | `core`, `i18n`, `integrations`   |
| `src/integrations/`      | What is known about one integration (WLED, power sources).                                                                                                    | `core`, `i18n`                   |
| `src/core/`, `src/i18n/` | Home Assistant plumbing without UI (types, entities, actions, history, colors, registration, `pilot/`, `slots/`) and the interface strings (English, French). | each other only                  |

A card never imports another card, and a badge never imports a card: what two
of them need moves down (to `core`, `components` or `energy`). The imports
that predate this rule are frozen, one by one, in
`tests/structure/ratchet/layer-exceptions.json`: mostly the Ambilight, HyperHDR
and LED group cards, which share models and elements, and the room header,
which reads the entity domains of the badges it hosts. The list only shrinks.

A card that shows what another card owns asks for it by name, without an
import: the 3D house card opens the details window of the LED group or the lamp
group card by making their element (`document.createElement`) and calling its
`openDetails()`, and falls back on Home Assistant's details when the element
is not there.

## How a card works

1. Home Assistant calls `setConfig(raw)`: `resolveConfig` applies the defaults
   and throws a readable error, which Home Assistant shows in place of the
   card. Elements only ever see the resolved config.
2. On each `hass`, the pure `model.ts` turns `hass` and the resolved config
   into plain data, and lists the entities it read (`watched`).
3. `shouldUpdate` renders again only when a watched entity changed
   (`src/core/watched.ts`).
4. A user gesture becomes an action (`src/core/action-handler.ts`,
   `src/core/actions.ts`): a service call, a navigation or the details.

## Failure

- **A wrong option** fails at `setConfig`, with a message written for the user.
- **A missing or unavailable entity** never throws: the model returns a
  resting state and the element shows it.
- **A request to Home Assistant that fails** (history, statistics, energy
  preferences) leaves the card without that part, or with a fixed, translated
  message. Every request goes through `src/core/request.ts`, which logs the
  failure once and throws a `RequestError`; an answer the cards cannot read is
  logged by the caller (`src/core/log.ts`). The raw error goes to the browser
  console (`[vivid-cards] …`), never to the screen, and no failure is silent.
- **A file of Home Assistant that cannot be read** (the house package: missing,
  too large, not a package) gives a fixed, translated message per category.
  It is fetched by `src/core/request.ts` too, from Home Assistant's own site
  only, within a size and a time.
- **Work is bounded**: history is read over a fixed window (24 hours, 7 days,
  the billing cycles shown), refreshed on a timer that stops when the element
  leaves the page; energy requests are cached five minutes.

## The contract with Vivid Pilot

[Vivid Pilot](https://github.com/Florian-BARRE/vivid-pilot) generates the
groups, aggregates and scenes of each room. The cards find them **only**
through two attributes every generated entity carries, never through an
entity id or a name, so renaming never breaks a card:

| Attribute          | Values                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------ |
| `vivid_pilot_node` | `all` (the home), `<area>` (a room), `all__<category>`, `<area>__<category>`               |
| `vivid_pilot_kind` | `group`, `state`, `any`, `mean`, `min`, `max`, `power`, `energy`, `battery`, `strip_power` |

Categories: `light`, `led`, `switch`, `door`, `window`, `presence`,
`temperature`, `humidity`, `pressure`, `co2`, `illuminance`, `battery`,
`power`. Groups, aggregates and scenes list their members in `entity_id`; a
`strip_power` sensor names its strip in `light`. Label groups carry
`vivid_pilot_label` and `vivid_pilot_category` and no node: the cards skip
them.

The 3D house card adds one address to this contract: Vivid Pilot serves a
house package to signed-in users at `/api/vivid_pilot/house/<name>.zip`
(`src/core/pilot/house-package.ts`; the same URL and shape of name are in
Vivid Pilot's `const.py` and `house/package_view.py`), and the card reads it
with `hass.fetchWithAuth`. Its entities are outside the
contract: they are named by the house package the user gives it, which
describes one home.

`src/core/pilot/` is the only code that reads these attributes; cards and
editors import its facade (`src/core/pilot/index.ts`). The values above are
mirrored by hand from Vivid Pilot (its `docs/reference/entities.md`), in
`node-key.ts` and `pilot-index.ts`, and pinned by
`tests/core/pilot/contract.test.ts` against
`tests/support/fixtures/pilot-contract.ts`. Changing the contract means
changing Vivid Pilot first, then these three places and this page. The
contract carries no version: a category the cards do not know yet is read as
its room.

## Tests

| Folder             | Holds                                                                                                                                                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/<path>/…`   | Behaviour tests at the path of what they test (`tests/energy/data.test.ts` for `src/energy/data.ts`).                                                                                                                     |
| `tests/structure/` | Structure guards: `imports/` (layers, the part loaded on demand), `tree/` (file size, names, tests at their mirrored path), `content/` (file header, requests sent from `core/request` only); frozen lists in `ratchet/`. |
| `tests/support/`   | Shared test code, named for what it provides (`source-tree.ts`, `fixtures/`). Holds no test.                                                                                                                              |

Tests run in Node without a DOM: models, configs and editor helpers are
tested; elements are checked by eye on the preview pages (`npm run dev`).

A ratchet list names what does not follow a rule yet (files over 400 lines,
files without a `Code Summary` header, imports against the layers). A guard
fails on a new entry and on a listed entry that is fixed; `npm run ratchet`
rewrites the lists and refuses to make one longer.
