# CareerOS architecture

This is how the app in `app/` is organised, and the rules that keep it easy to change. Some of it describes the target that the cleanup epic (#28) is moving to; the epic's issues say which parts are not true yet.

## Layers

Code may import from its own layer or from a layer below it. Never from a layer above.

```
features/*            screens, their stores and their copy      (top)
ui/                   design system: no knowledge of CareerOS data
ai/  honesty/  export/  ingest/     domain services
domain/               shared domain logic (profile usability, labels, titles)
state/                helpers for feature stores (loading, saving, Claude calls)
model/                types, zod schemas, repo (the only code that reads and writes the store)
runtime/              the Claude artifact runtime or the local dev runtime  (bottom)
```

Rules:

- `ui/` imports nothing from the app except `ui/`. A component that needs CareerOS data belongs in a feature.
- A feature never imports another feature's files. If two features need the same thing, it moves down to `domain/` (logic), `ui/` (a generic component) or `features/messages.ts` (shared copy). The one exception is composition through the other feature's `index.ts` (for example, Profile shows `AddLink` from `features/links`).
- Only `model/repo.ts` talks to `runtime.store`. Only `ai/task.ts` talks to `runtime.ai`. Only `ingest/` talks to `runtime.browser`.
- `honesty/` is pure functions with no imports above `model/`. It decides what may be shown or saved. Claude never decides that.
- The import-boundary lint rule (`npm run lint`) enforces these rules.

## A feature folder

```
features/<name>/
  index.ts          the feature's public API: the screen and anything another feature may compose
  <Name>Screen.tsx  the screen, routed from router.ts
  <name>Store.ts    a zustand store built on state/ helpers; all I/O goes through it
  <name>.ts         pure logic, unit-tested without React
  copy.ts           every user-facing string the feature shows
  <name>.css        styles, using only tokens from ui/tokens.css (npm run lint checks for raw colours)
  <name>.test.tsx   behaviour tests through the screen; over 400 lines, split by behaviour (<name>.<behaviour>.test.tsx)
```

A store's state extends `AsyncSlice` from `state/async.ts` and starts from `asyncSlice(set)`, and its actions run through `withLoad`, `runSave` or `runClaude`, which set `busy`, `saveError`, `loadError` and `notice` the same way in every store. The store passes in its own words (`SAVE_FAILED`, `aiNotice`), so `state/` holds no copy.

Its spec is `docs/specs/<name>.md`. A PR that changes a feature's behaviour updates its spec in the same PR.

### Adding a feature

1. Create the folder above.
2. Add a route in `src/router.ts`. If it belongs in the sidebar, also add a `NAV` entry in `src/nav.ts`.
3. If it calls Claude, add one task file (see below).
4. Write `docs/specs/<name>.md` and the tests first.

Nothing outside the folder, `router.ts`, `nav.ts` and its Claude task should need to change.

## Claude tasks

Each call to Claude is one file in `ai/tasks/` that exports a `Task<Input, Output>` (see `ai/task.ts`):

- `name` and `tier` (quick, default or complex)
- `prompt(input)`: builds the prompt, with the person's data passed as data (`asData` fences from `honesty/checks.ts`), never as instructions
- `schema`: a zod schema for the answer, which `runTask` checks (it retries once, then fails with the `failed` code)
- `check(out, input)`: optional. It runs the honesty gate on the answer, so code decides what is kept.

Every task runs through `runTask(rt, task, input)`, the only code that calls `runtime.ai.json`. The runtime throws an `AiError` with a code, and `ai/errors.ts` turns that code into words for the person. Before `runTask`, the caller refuses a prompt that is too big with `assertFits(rt, task.prompt(input))` from `ai/size.ts`; size limits there are measured in UTF-8 bytes. Work around the call that is not about Claude, such as saving a source first (`addSourceAndRead` in `readResume.ts`) or building the input, stays in the task file or the feature, not in the `Task` type.

Records that Claude proposes (`DraftRec` in `model/types.ts`) pass the draft gate in `honesty/draftGate.ts` before they are saved. `readResume`, `readLink` and the LinkedIn import all use it.

## Honesty rules

The checks that keep a resume true live in `honesty/`. `checkLine` in `honesty/checks.ts` runs the line rules in `honesty/rules/`, one file per rule, in the order the registry in `honesty/rules/index.ts` gives: `basis` (the line rests on records that exist and are not rejected), `numbers`, `numberWords`, `properTerms`, `roleWords`. A rule is a `LineRule` (see `honesty/rules/rule.ts`): it takes the line, the records it rests on, the extra records whose wording it may use (its position) and the context, and returns the problem it finds or nothing. `checkLine` reports the first problem found. Shared ways of reading text are in `honesty/text.ts`, and word lists are in `honesty/words/`. Adding a rule means adding the file, registering it, a test with passing and failing cases, and a line in `docs/specs/honesty.md`. A known limit that a rule cannot catch goes in the Known limits section of that spec.

## Where things go

| Thing | Place |
|---|---|
| User-facing copy | the feature's `copy.ts`; copy shared by several features goes in `features/messages.ts` |
| Copy below `features/` (Claude errors, page length, domain labels) | stays in its own layer, listed at the top of `features/messages.ts`; `npm run lint` (`scripts/check-copy.mjs`) fails on inline copy of 4 or more words in a feature component |
| Size and count limits | `ai/size.ts` (prompt and source sizes), `runtime/limits.ts` (store limits) |
| Domain helpers used by more than one feature | `domain/` |
| Test data and builders | `src/test/`: `builders.ts` (`aRecord`, `aTarget`, `aSource`, `fakeRuntime`, `seededRepo`), `render.tsx` (`renderWithStore`), `fixtures/`, and `screens/` for the setup that several test files of one screen share. Never imported by production code. |
| Component gallery | `ui/Gallery.tsx`, loaded only in development |
| Design tokens | `ui/tokens.css` |
| Component styles | next to the component in `ui/` (for example `Drawer.css`), imported by it; `ui/base.css` holds the reset and layout helpers |
| Build scripts | `app/scripts/`; their output is described in `docs/RELEASING.md` |

## Builds and outputs

- `npm run dev` runs the app with the local runtime and seed data.
- `npm run build:artifact` builds the release: `release/app.js`, `release/app.css`, `release/release.html`, and the personal page `plugin/careeros/app/careeros.html`. These are committed because the plugin and release publishing read them. Never edit them by hand.
- CI (CircleCI) runs the checks, type check, build and lint, plus unit tests. Branches run only the tests their change affects. `main` runs all of them. A third job, `e2e`, runs `npm run e2e` on every branch in the Playwright Docker image that matches `@playwright/test`; `e2e:release` stays out of CI because it needs the network.
