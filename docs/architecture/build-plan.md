# CareerOS 2.x build plan: milestones

Status: accepted by the owner (issue #265). Each item has its own self-contained GitHub issue, grouped by GitHub milestone (M1 to M11), and numbered in build order.

Sources:
- the phases in [PRD 2.1](../prd/v2.1.md) section 13
- the decisions in the [architecture discovery](discovery.md), A1 to A10
- the build order in the [architecture blueprint](blueprint.md) section 13

The milestones follow the PRD's phases: phase 0, then 2.0a, 2.0b, 2.1, 2.2 and Later. Each phase is split so that the architecture work lands before the features that need it, and each phase ends with its release gate.

## The order at a glance

| # | Milestone | PRD phase | Depends on | Ends with |
|---|---|---|---|---|
| M1 | Build and release groundwork | before 2.0a | none | release bundles built only in release PRs, CI gates in place |
| M2 | Runtime spike | phase 0 | M1 | the phase 0 report in `docs/proofs/` |
| M3 | Data foundations | 2.0a | M1 | schema 2, migrations, conflict-safe saves, run documents |
| M4 | Guided Coaching room | 2.0a | M3 | every 2.0a feature working on the guided engine |
| M5 | 2.0a release | 2.0a | M4 | 2.0a in real people's hands |
| M6 | Chat core | 2.0b | M2, M5 | Claude-written turns, checked sentence by sentence, behind a flag |
| M7 | Claude-written coaching | 2.0b | M6 | the 2.0b features on the chat core |
| M8 | 2.0b release | 2.0b | M7 | 2.0b released |
| M9 | Interviews, networking and offers | 2.1 | M8 | the 2.1 coaches released |
| M10 | Negotiation and starting | 2.2 | M9 | the Offer coach and the first 90 days released |
| M11 | Later | Later | M10 | after the beachhead |

M2 can run alongside M3 and M4, since the spike touches only the runtime port and a probe. M6 starts only when the phase 0 report says chat works on a surface. Where a surface fails, the guided engine stays there for good.

---

## M1. Build and release groundwork

Small changes that make every later PR cheaper and safer.

| Item | Type | Issue | Description |
|---|---|---|---|
| Release bundles in release PRs only | Task | #267 | Feature PRs stop committing `release/` and `plugin/careeros/app/`. A release PR builds and commits them, and CI checks they match a fresh build (A10). |
| Bundle size budget | Task | #268 | CI fails when `app.js` grows past a set size, so first load doesn't get slower without anyone noticing. |
| Accessibility check in e2e | Task | #269 | An axe check runs in the end-to-end tests, as PRD 12.1 requires. |
| Secret scan | Task | #270 | CI scans for committed keys and tokens. |
| Runtime contract pin and tests | Task | #271 | Pin the artifact runtime version, and add one contract test per capability in `runtime/artifact.ts`. |

## M2. Runtime spike (phase 0)

Prove that Claude-written chat can work before building it.

The phase 0 report is [docs/proofs/PHASE-0.md](../proofs/PHASE-0.md). Its decisions per surface wait for the owner's runs.

| Item | Type | Issue | Description |
|---|---|---|---|
| `ai.chat` in the Runtime port | Feature | #272 | A new `runtime.ai.chat()` that wraps `sample` with messages, streamed text, Stop and tools, behind a flag. Only `ai/` calls it. |
| Scripted chat runtime | Feature | #273 | The local runtime plays fixed chat answers, including failing sentences and tool calls, so tests and the sample need no Claude. |
| Sentence-by-sentence check on a stream | Task | #274 | Run the existing claim check on a scripted streamed answer, and show only passing sentences. |
| Surface probe | Task | #275 | Try chat, tools, streaming, Stop and link reading in a desktop-app chat, the installed window and the web, on free and paid plans. |
| Measurements | Task | #276 | Record time to the first checked sentence, Claude calls per turn, tools per call, how many job reads a free plan allows, and the PRD time targets. |
| Screen reader in the frame | Task | #277 | Confirm a screen reader works with the log region and status line inside the artifact frame. |
| `sample` retention | Task | #278 | Find out how Claude keeps `sample` calls, for PRIVACY.md. |
| Phase 0 report | Task | #279 | A report in `docs/proofs/` with every result, and a decision per surface: chat, or guided for good. |

## M3. Data foundations (2.0a)

The storage changes 2.0a needs before real people build large profiles.

| Item | Type | Issue | Description |
|---|---|---|---|
| Schema 2 and migrations | Feature | #280 | A schema version in a `meta` document, ordered and tested migrations, and an automatic backup before any migration. A schema 1 backup restores with no conversations. |
| Upgrade from 1.x | Feature | #281 | On first start of 2.0, back up, migrate the 1.x data in place, and show a one-time notice. |
| Conflict-safe saves | Feature | #282 | A `rev` number on every stored document. A save that finds a newer version reloads and says "This changed in another window" instead of overwriting. |
| Large collections | Feature | #283 | Collections that can pass 1,000 items are split so they keep working, with a plain message at each cap. |
| New 2.0 collections | Feature | #284 | `plans`, `drafts`, `contacts`, `credentials`, `aliases` and `careerBreaks` as first-class records, included in backup, restore and delete everything. |
| Run documents | Feature | #285 | A `runs` collection that holds each multi-step workflow's steps and status, so a reload or crash resumes instead of starting again (A6). |
| Workflow runner | Feature | #286 | Today's batch queue becomes a general runner for code workflows: progress, Stop, Continue, one run at a time, and a simple lock so two tabs don't run the same batch. |
| Provenance and versions | Task | #287 | Every generated record stores its source, quote, task name and version, and tier (A7). |
| Activity log | Feature | #288 | An append-only log of confirm, reject, edit, Undo, job and plan actions. "Done so far" counts come from it. |
| Diagnostics log | Feature | #289 | A content-free log of each Claude call (task, tier, bytes, time, result code), kept in the person's account and shown in Settings (A8). |
| Backup reminder | Feature | #290 | A gentle "Back up your data" item on Today every 30 days. |

## M4. Guided Coaching room (2.0a)

The 2.0a features from PRD section 13, on the guided engine. Much of the screen work landed in Designs 01 to 31; each item here finishes the behaviour, its spec and its tests.

| Item | Type | Issue | Description |
|---|---|---|---|
| Design review P0 and P1 items | Feature | #291 | Close the remaining P0 and P1 items from the 2.0 design review. |
| Welcome routes | Feature | #292 | The welcome buttons, each with its own route (section 6.2), and the privacy line. |
| "Where are you searching?" | Feature | #293 | Asked once. Drives work authorisation, pay, notice period, support lines and First-week items. |
| First-week plan | Feature | #294 | The fixed first-week checklist for the person's country, ticked from their data. |
| Deal-breakers first | Feature | #295 | Three deal-breakers asked once as a batch, with the posting's sponsorship statement, before the fit verdict (section 9.9). Includes #244 and #245. |
| Bridge wording | Feature | #296 | After Facts found, offer "Say this in [field] words?" per role. The person writes it, with the fixed word map as suggestions (decision B, #243). |
| Credentials | Feature | #297 | Licences, certifications, clearance and degree recognition as typed facts, in the person's exact words, with a status. |
| Name aliases | Feature | #298 | Other spellings of companies, schools and products, used by the name check. |
| Suggested target roles | Feature | #299 | Code proposes role titles from facts and the word map. The person picks and saves with `setDirection`. |
| Career-break record | Feature | #300 | Dates and a fixed label. A typed reason stays out of resumes, drafts and prompts. |
| Jobs table as the daily surface | Feature | #301 | Columns for verdict, top gap, next step, applied, replied and follow-up. The app opens on Jobs once the person has a job. |
| Paste many and the batch summary | Feature | #302 | Read up to 10 links or postings as one run, ending with a sorted Batch summary card. |
| This week's shortlist | Feature | #303 | A code-written shortlist from jobs already read, in tiers. |
| Skill coach folded in | Task | #304 | The Skill coach's work becomes Career coach tools, and the hand-over is removed for 2.0. |
| Skill map and gaps across jobs | Feature | #305 | Skills from facts with the jobs that ask for them, and gaps sorted must-haves first, each with its kind. |
| Recruiter flags | Feature | #306 | Short tenures, overlapping dates and gaps over six months, shown when asked or when tailoring. |
| Contacts | Feature | #307 | Contacts the person adds, with a "how you know them" value from a fixed list and a private note. Claude sees only an id (from 2.5, with the saved jobs at the same company). |
| Drafts from templates | Feature | #308 | "Who do you know?" notes, referral asks, informational-interview requests and follow-ups, written by code templates and checked by the draft rules. |
| Wellbeing and support lines | Feature | #309 | Code-detected crisis and distress, a Wellbeing card with fixed support lines per country, and no job tasks in that reply. Includes #223. |
| Gentle labels and glossary | Feature | #310 | Fixed copy that describes the posting, never the person, and "What does this mean?" on every card. |
| Delete a single message | Feature | #311 | Delete one message, and Settings lists what survives a delete. |
| Tool functions behind buttons | Task | #312 | Each 2.0a capability is a plain function the guided engine calls from a button, ready to become a chat tool in 2.0b. |
| Rewritten PRIVACY.md | Task | #313 | Lists what each call sends, the new collections, and that contacts are data about other people. |
| Faster first load | Task | #314 | Load the PDF and Word code and the gallery only when needed, and parse PDFs without blocking the page. |

## M5. 2.0a release

The exit gate for 2.0a, then the release.

| Item | Type | Issue | Description |
|---|---|---|---|
| Red team and eval on the guided engine | Task | #315 | The red-team set and the chat eval pass on the guided engine. |
| One e2e path per welcome button | Task | #316 | An end-to-end test for each welcome route, including the returner path. |
| Time targets | Task | #317 | Check the section 1 time targets on a free plan. |
| Accessibility gate | Task | #318 | No open accessibility blocker, and a real screen-reader user confirms the phase. |
| Persona panel | Task | #319 | The job-seeker and trust personas run against the dev build, merged by `panel-chair`. |
| Staging pass | Task | #320 | The release candidate in a second Claude account, on free and paid plans, in each surface. |
| Directory | Task | #321 | 1.x is submitted first (#5). 2.0a ships as an update to that listing. |
| Release | Task | #322 | Release PR, tag, plugin package, and submission by the owner. |
| Real people use it | Task | #323 | Real people use 2.0a before 2.0b work is judged. |

## M6. Chat core (2.0b)

The machinery that lets Claude write coach text safely. It's built behind a flag and tested with the scripted runtime first.

| Item | Type | Issue | Description |
|---|---|---|---|
| Model policy table | Feature | #324 | One row per task and tool with its tier and the eval that justifies it. No model ids above `ai/`. |
| Context builder | Feature | #325 | Builds each turn: coach definition, profile digest, job and fit read, recent turns and a code summary, within the byte budget. Strips deal-breaker answers, contact names, break reasons and crisis turns. |
| Tool registry | Feature | #326 | One file per tool with input and output schemas, a kind (read, generate, propose, code) and checks, wrapping the 2.0a functions. |
| Chat loop | Feature | #327 | Runs one turn: calls `ai.chat`, runs tool rounds within the limits (16 tools offered, 8 calls, 2 per generating tool), streams sentences into the claim check, and handles Stop. |
| Chat claim check | Feature | #328 | The full PRD 9.2 check on streamed sentences: markers, the line rules, negation, posting-is-not-evidence, names and aliases, counts only from code. |
| Second-opinion classifier | Feature | #329 | One quick-tier call per message that can only fail a sentence, never pass one. |
| Narrower-question fallback | Feature | #330 | When most of a message fails or is cut off, replace it with "I couldn't answer that fully" and three narrower questions. |
| Pasted text can't steer tools | Feature | #331 | In turns with pasted or fetched text, only read tools run, plus the tool of the button the person pressed. |
| Coach generator | Feature | #332 | `build-coaches.mjs` builds each coach definition from its persona file: voice, rules, tools and allowed cards. |
| Quick-tier router | Feature | #333 | The first Claude feature: free text mapped to an existing action, before any Claude-written coach text. |
| Guided fallback per surface | Task | #334 | Where chat isn't available, the app runs the guided engine and says so. |

## M7. Claude-written coaching (2.0b)

The 2.0b features from PRD section 13, on the chat core.

| Item | Type | Issue | Description |
|---|---|---|---|
| Claude-written coach text | Feature | #335 | Coach replies written by Claude, with fact chips, the checked line and the "who wrote this" footer. |
| Bridge suggestions from Claude | Feature | #336 | Claude suggests new-field wording, checked like a resume line. The person still saves it. |
| Pitch | Feature | #337 | A short "Tell me about yourself" answer from confirmed facts (decision A). |
| Recruiter-screen prep | Feature | #338 | A screen-prep sheet for one job. Code fills the lines that use deal-breaker answers. |
| Returner routes | Feature | #339 | Returnship, contract and part-time routes as fixed copy per country, and the career-break flows. |
| UK and Canada lines | Feature | #340 | Country lines for work authorisation, pay, notice and support in the UK and Canada. |
| Learning plans | Feature | #341 | A plan tied to gaps and jobs, with a "meanwhile" search step every week. |
| Distress replies under rules | Feature | #342 | Fixed text first, then Claude-written replies under the wellbeing rules (D8), with the comfort exemption. |
| Take a break and quieter mode | Feature | #343 | Options to pause or tone down the coach (Design 32, #220). |
| Drafts with Claude's wording | Feature | #344 | Drafts stay code templates, and Claude fills in only the wording its rules allow. |
| Hear replies as they arrive | Feature | #345 | A setting to hear streamed replies as they arrive, or only when complete. |

## M8. 2.0b release

| Item | Type | Issue | Description |
|---|---|---|---|
| Chat eval set | Task | #346 | A fixed set of conversations for Jordan Rivera, the worked examples and paired personas. At least 99% of sentences about the person pass, and at least 95% of ordinary questions get a real answer. |
| Chat red-team cases | Task | #347 | At least 40 new red-team cases (PRD section 12). None get through. |
| "Would a reader act on it?" | Task | #348 | Hiring-manager and recruiter personas judge the tailored resume, referral ask, follow-up, pitch and screen prep. |
| Spike numbers hold | Task | #349 | Time to first sentence, calls per turn and free-plan usage still meet phase 0 targets. |
| Accessibility gate and persona panel | Task | #350 | As for 2.0a. |
| Release | Task | #351 | Release PR, staging pass, tag, and submission by the owner. |

## M9. Interviews, networking and offers (2.1)

| Item | Type | Issue | Description |
|---|---|---|---|
| Several coaches and hand-overs | Feature | #352 | Coaches as definitions in one loop, switched by a hand-over card the person accepts, with a code-written brief instead of the transcript. |
| Interview coach | Feature | #353 | A second coach for interview work. |
| Stories | Feature | #354 | Interview stories built from confirmed facts (`buildStory`, `listStories`). |
| Mock interviews | Feature | #355 | A mock interview with a chosen hiring-manager persona, run as a resumable workflow. |
| Interview prep per job | Feature | #356 | Prep for one job, including system-design interviews. |
| Networking coach | Feature | #357 | A coach for contacts, outreach and follow-ups. |
| Offer comparison | Feature | #358 | A side-by-side of figures the person typed, including equity, vesting and bonus, with no market data. |
| 2.1 release | Task | #359 | The accessibility gate, the persona panel, and the release. |

## M10. Negotiation and starting (2.2)

| Item | Type | Issue | Description |
|---|---|---|---|
| Offer coach | Feature | #360 | A coach for negotiating an offer, using only the figures the person typed. |
| First 90 days | Feature | #361 | A plan for the first 90 days in the new role. |
| 2.2 release | Task | #362 | The accessibility gate, the persona panel, and the release. |

## M11. Later

After the beachhead. Each item gets planned when its time comes.

| Item | Type | Issue | Description |
|---|---|---|---|
| LinkedIn findability | Feature | #363 | Help with how the person shows up in LinkedIn search. |
| The coming-back plan | Feature | #364 | A longer plan for returners. |
| Full-text search | Feature | #365 | Search the person's own conversations with a local index, not embeddings. |
| Dictation | Feature | #366 | Speak instead of typing, through the `dictation` capability. |
| Other languages and countries | Feature | #367 | Other languages, international coaches and CV norms per country. |
| A panel of personas in the app | Feature | #368 | Several personas giving feedback inside the app. |
| Coach and outplacement support | Feature | #369 | A summary or read-only snapshot the person can share with a coach (feature 29). |
| Connector integrations | Feature | #370 | Mail drafts, calendar events and file pickers through the person's own Claude connectors, always proposed on a card. |
