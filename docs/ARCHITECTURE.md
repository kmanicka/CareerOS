# CareerOS architecture

This is how the app in `app/` is organised, and the rules that keep it easy to change. Some of it describes the target that the cleanup epic (#28) is moving to; the epic's issues say which parts are not true yet.

## Layers

Code may import from its own layer or from a layer below it. Never from a layer above.

```
features/*            screens, their stores and their copy      (top)
ui/                   design system: no knowledge of CareerOS data
ai/  honesty/  export/  ingest/  workflows/     domain services
domain/               shared domain logic (profile usability, labels, titles)
state/                helpers for feature stores (loading, saving, Claude calls)
model/                types, zod schemas, repo and migrate (the only code that reads and writes the store)
runtime/              the Claude artifact runtime or the local dev runtime  (bottom)
```

Rules:

- `ui/` imports nothing from the app except `ui/`. A component that needs CareerOS data belongs in a feature.
- A feature never imports another feature's files. If two features need the same thing, it moves down to `domain/` (logic), `ui/` (a generic component) or `features/messages.ts` (shared copy). The one exception is composition through the other feature's `index.ts` (for example, Profile shows `AddLink` from `features/links`).
- Only `model/repo.ts` and `model/migrate.ts` talk to `runtime.store`. Only `ai/task.ts` and `ai/chat.ts` talk to `runtime.ai` (`ai/checkedStream.ts`, the phase 0 spike, also calls `chat`). Only `ingest/` talks to `runtime.browser`.
- Only `ai/` calls `runtime.ai.chat()`, and only when `__CHAT__` is on. The flag is on in every build since 2.5 (#512); where `sample` can't take chat turns, the guided engine answers as the by-hand fallback. `runTurn` in `ai/chat.ts` refuses to run with it off (#327).
- `workflows/` holds the workflow contract and the runner (fixed flows as code state machines, each keeping a run document). A workflow that needs a feature's code, such as `readJobs@1`, is defined in that feature and handed to the runner.
- `workflows/capabilities.ts` is the registry of the coach's tools (PRD 10): each name maps to one plain function in `domain/`, `honesty/`, `export/` or `ai/tasks/`, its kind (read, generate, propose or code) and its zod input and output schemas. It sits here, not in `domain/`, because it binds functions from the layers above `domain/`. The 2.0b tool registry in `ai/tools/` (#326) wraps these entries for Claude, one file per tool, and gives Claude only what the capabilities give back: a contact's id, company and how they know them, a break's label, never a reason or a note.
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
- `tier`: read from the model policy table, `tierOf('<task>')` in `ai/policy.ts`, which records the evidence for each tier (#324). The diagnostics entry and the eval harness take the task's tier, so both follow the table. The rule for changing a row is in `docs/specs/eval.md`.
- `version`: raised on any change to the prompt or the schema. `ai/tasks/versions.test.ts` hashes each prompt (for a fixed input) with its schema and fails with "Raise <task>.version" when the hash in `ai/tasks/versions.json` changes but the version does not. The caller stores `stamp(task)` (task, version, tier and time) on what it saves: `prov.gen` on records, `gen` on documents.
- `prompt(input)`: builds the prompt, with the person's data passed as data (`asData` fences from `honesty/checks.ts`), never as instructions
- `schema`: a zod schema for the answer, which `runTask` checks (it retries once, then fails with the `failed` code)
- `check(out, input)`: optional. It runs the honesty gate on the answer, so code decides what is kept.

Every task runs through `runTask(rt, task, input)`, the only code that calls `runtime.ai.json`. It hands each answer to `checkAnswer(task, raw, input)` (schema, then `check`), which the sample screen also uses for its answers written ahead of time, so they meet the same checks. The runtime throws an `AiError` with a code, and `ai/errors.ts` turns that code into words for the person. Before `runTask`, the caller refuses a prompt that is too big with `assertFits(rt, task.prompt(input))` from `ai/size.ts`; size limits there are measured in UTF-8 bytes. Work around the call that is not about Claude, such as saving a source first (`addSourceAndRead` in `readResume.ts`) or building the input, stays in the task file or the feature, not in the `Task` type.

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
| A coach tool (PRD 10) | its function in `domain/`, `honesty/` or `ai/tasks/`, returning data (ids, counts, kinds, checked text), never a card or copy; its entry in `workflows/capabilities.ts`. The guided engine and the chat store call it through `CAPABILITIES`, and the words stay in the feature's copy. A read never returns a rejected fact, a deal-breaker answer, a contact's name or note, or a career break's reason (`capabilities.test.ts`). |
| Test data and builders | `src/test/`: `builders.ts` (`aRecord`, `aTarget`, `aSource`, `fakeRuntime`, `seededRepo`), `render.tsx` (`renderWithStore`), `fixtures/`, and `screens/` for the setup that several test files of one screen share. Never imported by production code. |
| The side panel (canvas) | the shell draws it; a screen opens it with `useCanvas()` from `features/canvas.ts`, with a fact id (the shell shows the profile's `FactPanel`) or its own title and content |
| Component gallery | `ui/Gallery.tsx`, loaded only in development |
| Design tokens | `ui/tokens.css`, described in [docs/design/SYSTEM.md](design/SYSTEM.md) |
| Component styles | next to the component in `ui/` (for example `Drawer.css`), imported by it; `ui/base.css` holds the reset and layout helpers |
| Build scripts | `app/scripts/`; their output is described in `docs/RELEASING.md` |

## Builds and outputs

- `npm run dev` runs the app with the local runtime and seed data.
- `npm run build:artifact` builds the release: `release/app.js`, `release/app.css`, `release/release.html`, and the personal page `plugin/careeros/app/careeros.html` with copies of `app.js` and `app.css` beside it. These are committed because the plugin and release publishing read them. Never edit them by hand. Only a release PR (branch `release/<issue>-<version>`) commits them; feature PRs leave them as they are on `main`, and CI fails a feature branch that changes them ([RELEASING.md](RELEASING.md)).
- The document libraries (pdf.js, mammoth, docx, pdf-lib) stay inside `app.js`, so the page's hash pin covers them and nothing loads from another host (#61). They are kept out of first-load work this way (#314): the bundler wraps each one so its code runs only the first time `app/src/libs.ts` loads it, and the pdf.js worker code, the largest part, is bundled as a string, not as code, so the page does not parse it at start. A PDF is read in a Web Worker made from that string through a Blob URL. If the frame refuses workers, the same code runs on the main thread. We chose this over separate library files beside `app.js`, which would add files for the page to pin and the skill to publish.
- CI (CircleCI) runs the checks, type check, build and lint, plus unit tests. Every branch builds the app; only `release/*` branches must match a fresh build. Branches run only the tests their change affects. `main` runs all of them. A third job, `e2e`, runs `npm run e2e` on every branch in the Playwright Docker image that matches `@playwright/test`, then `npm run e2e:release` against the committed release, which needs no network. On a feature branch that is the last released build.
