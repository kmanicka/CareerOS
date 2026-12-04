# Spike: which surfaces give sample with tools

Issue: #504. Milestone M13 (2.5 phase 0). PRD: [v2.5.md](../prd/v2.5.md) sections 5.1 and 13. Written 2026-12-03.

The question: where does `sample` come with tools and streaming, so the 2.5 agent loop can run? Surfaces: a chat in the Claude desktop app, the installed window, claude.ai on the web, the Code tab's Artifacts pane and the mobile apps, each on a free and a paid plan.

**Status: the contract names no surface, so nothing changes in `runtime/surfaces.ts` yet.** The table below says what the contract promises and what has been run live. The live runs are the owner's (checklist at the end); phase 2 updates `surfaces.ts` from them, as planned below.

## What was checked, and how

- The contract 0.2.99 type definitions: `sample.d.ts` in full, and the parts of `claude.d.ts`, `desktop.d.ts`, `dictation.d.ts`, `tts.d.ts` and `downloads.d.ts` that name surfaces.
- The live results so far: runs 1 to 5 in [RESULTS.md](RESULTS.md) and the phase 0 report [PHASE-0.md](PHASE-0.md).
- How the app decides today: `chatAvailable()` in `runtime/artifact.ts` is true when `sample` is callable and `sample.limits()` has a `tools` member. `CHAT_DECIDED` and `GUIDED_FOR_GOOD` in `runtime/surfaces.ts` are read only by `surfaces.test.ts`, which holds them to the PHASE-0.md Summary. No app code reads them.

## What the contract says

- **No surface is named for `sample`.** Other capabilities name theirs (dictation and text to speech list the mobile apps, Safari, Firefox, pop-out windows and the Code tab's Artifacts pane as places they don't work; `desktop` works only in the installed window). `sample` doesn't, so the contract neither promises nor rules out any surface.
- **Where `sample` is absent.** `claude.use("sample")` resolves `null` where the view never can sample: a page framed by a host that is not a Claude viewer, and, "for now", the page served top-level as its own page on the artifact's host. Any other top-level copy has no `window.claude` at all.
- **Tools are decided per view, at run time.** `sample.limits()` has a `tools` member "only when this view can run tools"; elsewhere a call with tools rejects `tools_unavailable`. That is what `chatAvailable()` checks.
- **Streaming can silently not stream.** "A viewer app that cannot stream yet is simply one call whose `text` and `delta` are both the whole answer." The page can't tell in advance; it only sees the answer arrive at once. The chat still works there, but the first sentence shows only when the whole answer is done.
- **Plans change the tier and the usage, not the capability.** "The platform may serve a nearby cheaper tier when the viewer's plan lacks the one asked for" (`modelTierApplied` says which answered). A usage limit rejects `rate_limited` with `reason: "usage_limit"`, possibly part-way through. `sampling_disabled` means Claude is not available for that account or organization. Nothing says free plans lose tools.
- **`modelTiers` may be missing** from `limits()` on some viewers; then assume default, complex and quick.

## The table

"Per contract" is what the contract says for that surface. "Verified live" is what a run showed, with its source; "not run" means no result yet.

| Surface | Plan | `sample` per contract | Tools per contract | Streaming per contract | Verified live |
|---|---|---|---|---|---|
| Desktop chat (a chat in the Claude desktop app) | paid | not named; `use()` decides | only if `limits().tools` | may arrive in one piece | **sample, 16 tools (one round), streaming and Stop work**; first delta 615 ms, first sentence 815 ms (run 5) |
| Desktop chat | free | not named | only if `limits().tools` | may arrive in one piece | a single `sample` call works (run 4); tools and streaming not run |
| Installed window | paid | not named | only if `limits().tools` | may arrive in one piece | `sample` granted, `limits()` reported up to 16 tools (run 1, owner); tools, streaming and Stop not run |
| Installed window | free | not named | only if `limits().tools` | may arrive in one piece | not run |
| claude.ai on the web | paid | not named | only if `limits().tools` | may arrive in one piece | not run |
| claude.ai on the web | free | not named | only if `limits().tools` | may arrive in one piece | not run |
| Code tab Artifacts pane (desktop app) | paid | not named | only if `limits().tools` | may arrive in one piece | not run |
| Code tab Artifacts pane | free | not named | only if `limits().tools` | may arrive in one piece | not run |
| Mobile app (iOS, Android) | paid | not named | only if `limits().tools` | may arrive in one piece | not run |
| Mobile app | free | not named | only if `limits().tools` | may arrive in one piece | not run |
| The artifact's own page, opened top-level | any | **no**: `use()` resolves `null` "for now" | no | no | not run |

## Plan for `runtime/surfaces.ts` in phase 2

1. **The owner fills the Verified live column** with the checklist below.
2. **Each surface and plan is decided by the phase 0 rule** (PHASE-0.md): chat if messages, tools, streaming and Stop work, 7g (the app's own loop) passes, and the first checked sentence shows in about 4 seconds or less; guided for good otherwise.
3. **The decisions move to `surfaces.ts` in the phase 2 PR that turns `__CHAT__` on**:
   - `Surface` gains `'code-tab'` and `'mobile'`.
   - `CHAT_DECIDED` and `GUIDED_FOR_GOOD` list the decided rows.
   - `surfaces.test.ts` reads this file's table instead of the PHASE-0.md Summary (or both, while PHASE-0.md still has rows), so the lists and the table can't drift.
4. **At run time, `chatAvailable()` stays the switch.** The app can't reliably tell surfaces apart (the contract says to go by what a capability reports, not by the place), so it doesn't try. Where `limits().tools` is there, chat runs; where it isn't, the guided fallback (PRD 5.4) runs with the reason `tools_unavailable` or `no-chat`.
5. **If a surface is decided guided for good while it does report `limits().tools`** (for example, tools work but streaming arrives in one piece and the first sentence is too slow), that needs a run-time signal the app doesn't have. Phase 2 then opens an issue for it rather than sniffing the user agent; until it is fixed, that surface runs chat.

## Owner-run checklist

Use the probe plugin from `docs/proofs/careeros-probe`, as in [RESULTS.md](RESULTS.md#how-to-run-for-a-non-technical-person), with the updated probe (it now has 7f and 7g). Fictional data only. Do every surface and plan in the table.

1. Publish the probe page once per account: in a Claude chat, "run the CareerOS probe".
2. Open the link on the surface:
   - **Desktop chat:** from the chat in the Claude desktop app.
   - **Installed window:** "Ask to install as app" on the page, then open its own window.
   - **Web:** the same link in a browser on claude.ai.
   - **Code tab Artifacts pane:** in the desktop app's Code tab, open the probe artifact in the Artifacts pane.
   - **Mobile:** the same link in the Claude app on a phone. Write down iOS or Android.
3. Press **0. Environment** and **1. sample**. If `use('sample')` is null, the row is done: write "no sample".
4. Press **7e, Read sample.limits()**. Write down whether `tools` is present and its `maxCount`, and `modelTiers`.
5. Press **7a** (messages), **7b** (streaming), **7c** (Stop), **7d** (16 tools, then 17), **7f** (tool rounds) and **7g** (stop at the first tool call), one at a time, waiting for each.
6. From 7b, write down the time to first delta, the time to the first finished sentence, and "streamed in more than one piece".
7. Press **Copy results** and paste the text into [RESULTS.md](RESULTS.md) as the run for that surface and plan (runs 6 to 10 are waiting; add runs 11 and up for the Code tab and mobile).
8. Fill in the Verified live cell: what worked, the first-sentence time, and the run number. Fill the 7f and 7g columns in [SPIKE-NATIVE-TOOLS.md](SPIKE-NATIVE-TOOLS.md) from the same run.
9. Apply the rule in "Plan" step 2 and write the decision for each row in the PHASE-0.md Summary. The owner approves each in the PR that fills it in.
