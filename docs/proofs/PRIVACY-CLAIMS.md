# What backs each PRIVACY.md claim

Every claim in [PRIVACY.md](../../PRIVACY.md) maps to code, a test or a proof run. A PR that changes one of these changes both files.

| Claim in PRIVACY.md | Backed by |
|---|---|
| Everything you add is stored in your own Claude account, in storage that belongs to the CareerOS page | `app/src/runtime/artifact.ts` (`store` uses the artifact runtime's `db`); only `model/repo.ts` reads and writes it (import-boundary lint) |
| Answers about must-haves are never put on a resume or into LinkedIn edits | `domain/eligibility.ts`; answers live in `meta/eligibility`, which `ai/tasks/writeResume.ts` and `writeLinkedInEdits.ts` never read |
| Claude is not sent those answers | `ai/tasks/assessFit.test.ts`: "are never sent to Claude: the prompt is the same with or without them" |
| No CareerOS server and no CareerOS account; no telemetry, analytics or tracking | No `fetch`, `sendBeacon`, `XMLHttpRequest` or `WebSocket` call in `app/src` outside the runtime; Claude calls go only through `ai/task.ts` → `runtime.ai`. Checked by reading the code (grep), not by a test |
| Only the text for that task is sent, when you ask | Each Claude call is one task in `ai/tasks/`, started by the person's action |
| Text from postings and pages is passed as data, not instructions | `asData` fences in `honesty/checks.ts`, used by every task in `ai/tasks/` |
| It is sent through the artifact service's call to Claude, from your own account | `runtime/artifact.ts` (`ai.json` → `sample.json`). Whether Claude treats it like a chat message is not verified, and PRIVACY.md says so |
| The browser loads two typefaces from Google Fonts, and the libraries from jsDelivr at fixed versions | The `<link>` in `plugin/careeros/app/careeros.html`; `app/src/libs.ts` (pinned URLs, checked against `package-lock.json` by `scripts/build-artifact.test.mjs` and `plugin/check.mjs`) |
| The libraries are loaded the first time you read a PDF or Word file or download a resume | `app/src/libs.ts` loads each on first use; `e2e/release.spec.ts` "the release reads a PDF and a Word file…" |
| Links are read in the Claude desktop app's browser; nothing is written to the site | Only `ingest/` talks to `runtime.browser`, which offers `readPage` and `readTree` only (`runtime/types.ts`) |
| LinkedIn: only your own profile, the listed pages, one at a time a second apart; anyone else's is refused before more is read or anything is saved; nothing is written | `features/linkedin/folio/read.ts` (`isOwnProfile`, `PACE_MS`); `importProfile.test.ts` "refuses someone else's profile…", "waits the same one second…", "the reader only reads"; `links.test.tsx` "refuses someone else's profile, saving nothing". The owner-control words are from LinkedIn's page as of 2026-11 and need a real-account check (#4) |
| The honesty checks are not a guarantee | `docs/specs/honesty.md`, Known limits |
| Export saves one file with everything; Restore puts it back | `model/backup.ts`; `model/backup.test.ts` "round-trips all data and writes the header" |
| A backup holds sources, facts, jobs, fit reads, resumes, direction, LinkedIn text and edits, and answers; it is not encrypted | `exportBackup` in `model/backup.ts` writes plain `JSON.stringify` of exactly these |
| A downloaded resume holds its lines and contact details, not encrypted | `app/src/export/` (Word and PDF builders); no encryption anywhere in `app/src` |
| Delete everything keeps removing until each part is empty, then checks nothing is left; otherwise it says not everything was deleted | `repo.wipe` in `model/repo.ts`; `model/repo.test.ts` "wipe deletes a store with more than one read of records…" and "wipe fails, rather than saying it worked…"; `features/settings/settings.test.tsx` "when a removal fails…" |
| Delete everything does not touch files on your device | It only calls `runtime.store` (`model/repo.ts`); the page has no access to the device's files |
| Feedback: GitHub receives the note when the page opens; only the note, kind, version and place are included | `features/feedback/issueUrl.ts` (`buildIssue` puts only those in the address); `feedback.test.tsx` "shows a preview equal to the decoded title and body" |
