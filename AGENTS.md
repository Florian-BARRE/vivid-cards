# Vivid Cards

Lovelace cards and badges for Home Assistant, shipped as one bundle through HACS; they find by themselves the
entities [Vivid Pilot](https://github.com/Florian-BARRE/vivid-pilot) generates. Run, test and install:
[`README.md`](README.md).

<!-- prettier-ignore-start -->
<!-- ai-dev-kit:begin public - common block, public variant (no workplace reference), written by kit project check --fix --public from the kit's template; change the template, never this copy -->
## How work is done here

- **Memory, always**: before any work, load `workspace`, `workspace-tree` (where the subject belongs) and `brain-memory`, read the directives and recall this project's tag (given by the lead's
  spec, never written in this public repository).
  A worker retains nothing and reports what lasts to its lead; alone with the owner, retain it.
- **Writing code**: load `code-cycle` (Developer part) and `coding-standards`.
- **Reviewing a merge request**: load `code-cycle` (Reviewer part) and `coding-standards`.
- **Results and questions** go to whoever gave you the task.
- The project's own rules follow below: they add to the skills, they never repeat them.
<!-- ai-dev-kit:end -->
<!-- prettier-ignore-end -->

## Checks

- Fast (before every push): `npm run check` (format, lint, typecheck, every test with the structure guards, build;
  under a minute). CI runs the same command.
- The structure guards alone: `npx vitest run tests/structure`. Their frozen lists (`tests/structure/ratchet/`)
  are rewritten by `npm run ratchet` once a file follows the rule again; a list is only committed shorter.

## Commands

A new worktree has no dependency installed and nothing running. A worker runs these only when its task needs them,
and stops what it started before it reports:

- Prepare (install dependencies): `npm ci`
- Start: `npm run dev` (the preview pages with a simulated Home Assistant, no real one needed)
- Stop: end the `npm run dev` process (Ctrl+C); it starts nothing else.

## Rules of this project

- A test sits at the path of what it tests (`tests/energy/data.test.ts` for `src/energy/data.ts`) and is named
  after its subject, never a version or a ticket.
- Read [`CONTRIBUTING.md`](CONTRIBUTING.md) before changing the code: the layout, how to add a card or a badge.
- Code, comments and commit messages in English ([Conventional Commits](https://www.conventionalcommits.org/));
  every text shown to the user exists in English and in French (`src/i18n/`).
- No agent signature in a commit: no `Agent:` trailer, no co-author line, no mention of Claude or of another
  assistant, in the message as in the pull request.
- A card is a pure, tested model (`model.ts`) and a view. Status badges extend `src/badges/base/`.
- Options are checked in one place per card (`resolveConfig`); elements only see the resolved config.
- Colors come from Home Assistant's theme variables and `src/components/shared-styles.ts`.
- Vivid Pilot's entities are found through their two attributes only (`src/core/pilot/`), never through a name
  or an entity id. Changing this contract means changing Vivid Pilot too, and the page that describes how the two
  work together; say so in the pull request.
- Imports go down the layers of [`docs/architecture.md`](docs/architecture.md): a card never imports another card.
- A request to Home Assistant goes through `src/core/request.ts`; the screen shows a translated message, never
  the text of an error.
- This repository is public: no personal data (names, real meter or device ids, addresses, tariffs, invoices,
  consumption) in code, preview data, tests or documentation: examples are made up.
- `npm run deploy` copies the bundle into a real Home Assistant: ask the owner first.
- On `main`, a new `version` in `package.json` publishes a release (the **Auto release** workflow): change it
  only with the owner's agreement. A change of a workflow in `.github/` is the owner's to merge; actions
  stay pinned to a commit, with the version in a comment.

## Documents

[`docs/README.md`](docs/README.md) is the index: one page per card and badge, the guides, the
[architecture](docs/architecture.md). The changelog is [`CHANGELOG.md`](CHANGELOG.md).
