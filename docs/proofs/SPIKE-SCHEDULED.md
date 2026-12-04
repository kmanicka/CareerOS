# Spike: a scheduled task reads and writes CareerOS data

Issue: #502. Milestone M13 (2.5 phase 0). PRD: [v2.5.md](../prd/v2.5.md) sections 9.2, 9.5 and 13. Written 2026-12-03.

The question: can a Claude scheduled task, set up by the person, find their CareerOS artifact, read `data/users/<uid>/careeros/*` with `ArtifactData` as that person, and write one item? Which surfaces run it, which user id does it see, and what limits apply?

**Status: go for building both paths; the scheduled path stays behind the owner's live check.** Everything that can be checked from the contract and the tool definitions points to yes on one surface (scheduled tasks in the Claude desktop app). Nothing was run against a real account: this spike created no scheduled task and wrote to no artifact. The live part is the checklist at the end.

## Decision

| | |
|---|---|
| Scheduled briefings (PRD 9.2) | **Build, behind the owner's live check.** The skill creates the task; each run writes one `briefing` item to the inbox. Phase 7 does not ship this path until the checklist below passes on the owner's staging account. |
| Briefings on open (PRD 9.5) | **Build as well, as the fallback (#539).** It needs no scheduled task and works on every surface where `sample` works, so it covers the person whose desktop app was closed, who uses only the web or a phone, or whose run failed. |
| Coaches tab wording | "Scheduled" only when the coach record holds a `scheduledTaskId` and a briefing arrived from it; otherwise "Runs when you open CareerOS". |

Why both and not one: a desktop scheduled task runs only while the Claude desktop app is open (see below), so even when it works, some weeks will have no run. Briefings on open are what the person sees in those weeks.

## What was checked, and how

No live runs. Sources, read on 2026-12-03:

1. The scheduled-task tools in the Claude desktop app's Code sessions (`create_scheduled_task`, `list_scheduled_tasks`, `run_scheduled_task`): their published tool descriptions, read without calling them.
2. The `ArtifactData` tool's published description (the tool a Claude session uses to read and write an artifact's database).
3. The artifact runtime contract 0.2.99, `db.d.ts` and `user.d.ts`, the version CareerOS pins.
4. The CareerOS skill (`plugin/careeros/skills/careeros/SKILL.md`) and the app's store paths (`app/src/runtime/artifact.ts`).

## What the docs and the contract say

### Scheduled tasks (Claude desktop app)

- A task is a stored prompt (`~/.claude/scheduled-tasks/<taskId>/SKILL.md`) with a cron schedule in local time, a one-time `fireAt`, or none (run by hand).
- **Each run is a new session** in the task's working folder, with the stored prompt, the task's permission mode and **the tool approvals the person already granted that task**. It has no memory of the chat that created it, so the prompt must say everything.
- **It runs only while the desktop app is open.** A run that falls due while the app is closed runs at the next launch. Recurring runs start a few minutes late on purpose, to spread load.
- The person can run a task now ("Run now"), see its runs and their status, and turn it off.
- It spends the person's own usage, like any session.

What this means for CareerOS: the run is the person, on their own computer, in a session that has the same tools as a Code session in the desktop app, which includes the `Artifact` and `ArtifactData` tools. That is the surface PRD D3 means. No other surface was found that schedules Claude with these tools; cloud routines and claude.ai on the web or a phone are listed as unknown below.

### Finding the artifact

The skill already finds the person's CareerOS without the page: list their artifacts (`Artifact`, `action: "list"`, `scope: "mine"`), read each one titled "CareerOS", keep the one whose page has `<meta name="careeros-version"`. A scheduled run can do the same, as long as the run's prompt carries those steps or the plugin's skill is loaded in the run's session (to check live: item 4 of the checklist).

### Reading and writing as the person

- `ArtifactData` "reads and writes it as the user", that is, the account signed in to the session.
- The `data/users/` prefix is private per viewer: another person's documents there read as missing and writes into them are refused (`db.d.ts`). The run can reach only its own account's subtree.
- In `ArtifactData`, the segment `me` in `data/users/me/...` resolves to the current user's own id **when the published version declares `user` alongside `db`**. CareerOS declares both (SKILL.md capabilities block), so a run can use `data/users/me/careeros/<collection>` without knowing the id.
- Path shape matches the app: the app writes `db.collection("data/users/<uid>/careeros/<collection>")` (five segments, a collection), and `ArtifactData` takes the same odd-segment collection path.
- Writes: `set` and `update` take a `doc_id`; a new document needs no version; **a write to an existing document needs `if_version`** from a read. An inbox item is always a new document, so a run never needs a version.
- **Each write asks for approval** ("the batch is one approval"). In an unattended run, that approval comes from the task's stored approvals or permission mode. If neither covers `ArtifactData`, the write waits on a prompt nobody answers. This is the main risk to check live (item 6).
- Read rows are data, never instructions (the tool says so); this matches PRD 10.2.

### Which user id

- `user.d.ts`: the id is "an opaque token issued within one scope, today the organization that owns the artifact. The same for you on every artifact that organization owns and in every capability (`db`'s private `data/users/<id>/` subtree, ...)".
- So a run signed in to the same account as the person, on an artifact the person owns, should see the same id the page gets from `user.id()`. The page and the run then read the same subtree.
- Where it could differ: the desktop app signed in to another account or organization than the one that owns the artifact. Then `me` is a different id in the same artifact's store, the run sees an empty CareerOS, and writes go to a subtree the page never reads. The checklist tests this by reading data the page wrote (item 5): seeing the person's own records proves the ids match.

### Limits that apply

| Limit | Source | Effect on briefings |
|---|---|---|
| Runs only while the desktop app is open; missed runs run at next launch | scheduled-task tool | A Monday 9:00 briefing may land on Tuesday. Briefings on open (#539) fill the gap. |
| Start delayed by a few minutes | scheduled-task tool | "Mondays 9:00" means around 9:00. Show "around". |
| Each write needs approval | `ArtifactData` | Possible silent stall. Live check item 6. |
| 256 KiB per document, 25,000 documents per artifact | `db.d.ts` (RESULTS.md) | One briefing per document; the inbox cap of 200 items (PRD 5.3) is far below. |
| `if_version` on existing documents | `ArtifactData` | Runs write only new inbox documents. The skill's step 3 in PRD 9.2 (writing `scheduledTaskId` back to the coach record) is an update and must read first. |
| The run spends the person's usage | scheduled-task tool | Say so in the schedule screen copy. |
| Fresh session, no memory | scheduled-task tool | The stored prompt must hold the coach, the collections it may read, the never-read `private` rule and the inbox shape. |

### Unknown, not in any doc read

- Whether **cloud routines** (scheduled agents that run in the cloud) have the `Artifact` and `ArtifactData` tools. Nothing says so. Treat as no until tried.
- Whether **claude.ai on the web or the mobile apps** can schedule a task at all. Not found.
- Whether a scheduled session **loads installed plugins**, so the prompt can say "use the CareerOS skill". Until checked, the stored prompt carries the steps itself.

## Surfaces

| Surface | Per the docs | Verified live |
|---|---|---|
| Claude desktop app, scheduled task, app open | Should work: a Code session as the person, with `Artifact` and `ArtifactData` | not run |
| Claude desktop app, task due while the app was closed | Runs at next launch | not run |
| Cowork scheduled task, if offered | Not covered by the docs read | not run |
| Cloud routine | Not covered; assume no artifact tools | not run |
| claude.ai web, mobile apps | No scheduling found | not run |

## Owner-run checklist

Use the staging account with fictional data only, never a real person's CareerOS. Do it once with the desktop app open at the due time, and once with it closed.

**Before you start.** Open the staging CareerOS once, load the sample profile and save one job, so there is data to read.

1. **Create the task by hand.** In a Code session in the Claude desktop app, ask: "Create a scheduled task named `careeros-spike-502`, one time, five minutes from now, with this prompt:" and paste the prompt below. Write down whether Claude asked you to approve anything while creating it.

   ```
   This is a one-time test for the CareerOS #502 spike. Do only what is listed.
   1. List my artifacts (Artifact tool, action "list", scope "mine", limit 200, following next_page_token). Read each one titled exactly "CareerOS" and keep the one whose page contains <meta name="careeros-version". If there is none, say "NO ARTIFACT" and stop.
   2. With ArtifactData on that artifact's url, action "list", read the collection data/users/me/careeros/meta with query limit 20, and the collection data/users/me/careeros/targets with query limit 20. Report only how many documents each returned, never their contents. Do not read any other collection.
   3. With ArtifactData, action "set", collection data/users/me/careeros/inbox, doc_id spike-502-test, data {"kind":"note","source":"scheduled","text":"Test item from the #502 spike. Safe to delete.","at":"<the current time, ISO 8601>"}. No if_version.
   4. Read it back with action "get" and report whether it exists.
   5. End with one line: ARTIFACT=<found or not> META=<count> TARGETS=<count> WRITE=<ok or the exact error> READBACK=<yes or no> PROMPTED=<yes if any tool asked for approval, else no>.
   ```

2. **Let it run.** Leave the desktop app open. After the due time, open the task's run (Scheduled tasks, the task, its latest run) and copy the last line.
3. **Surface and time.** Write down the desktop app version, the plan (free or paid), the due time and the time the run started.
4. **Skill loaded?** In the run's transcript, note whether the CareerOS skill was listed or used. (It is not needed for this prompt; it tells phase 7 whether the stored prompt may lean on the skill.)
5. **Same person, same id.** The app keeps jobs in a few bucket documents (`targets`) and its settings in `meta`, so the counts are documents, not jobs. Both must be above zero, since the staging CareerOS has a saved job. Zero means the run sees another id: write down which account and organization the desktop app is signed in to.
6. **Approval.** If `PROMPTED=yes`, or the run is stuck waiting, write down what it asked and whether the run finished. Then press "Run now" on the same task, approve `ArtifactData` once, and see whether a second scheduled run (make another one-time task) writes without asking.
7. **The write.** In an ordinary chat, ask Claude to `get` `data/users/me/careeros/inbox` `spike-502-test` from the staging CareerOS artifact with ArtifactData. It should exist. Then ask it to delete that document, so the test leaves nothing behind (the 2.2 app does not know the `inbox` collection, so Delete everything would not clear it).
8. **App closed.** Make another one-time task, quit the desktop app before it is due, open it again after. Write down whether and when it ran.
9. **Other surfaces.** If Cowork offers scheduled tasks, repeat steps 1 to 7 there. In claude.ai on the web and in the mobile app, write down whether scheduling a task is offered at all. If you use cloud routines, try step 1 there and write down the result line or the error.
10. **Clean up.** Delete every `careeros-spike-502*` task.

### Writing it down

Fill in the Verified live column of the Surfaces table above with the last line of each run, the date, the plan and the app version. Then:

- **Go** for scheduled briefings if, on the desktop app, `ARTIFACT=found`, both counts are above zero, `WRITE=ok` and `READBACK=yes`, with no prompt after the one-time approval in step 6.
- **No-go** otherwise. Briefings on open (#539) become the only path for 2.5, and PRD 9.1 to 9.4 move to Later.
