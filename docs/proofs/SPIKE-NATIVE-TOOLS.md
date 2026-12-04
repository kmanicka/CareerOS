# Spike: native sample tool execution against the app's own loop

Issue: #503. Milestone M13 (2.5 phase 0). PRD: [v2.5.md](../prd/v2.5.md) sections 5.1 and 13. Written 2026-12-03.

Two ways to run the coach's tools in the page:

- **The app's own loop (today).** `chatOver` in `app/src/runtime/artifact.ts` offers the tools to `sample`, and at Claude's first tool call it records the calls, stops the call, and resolves `stop: 'tool'`. `runTurn` in `app/src/ai/chat.ts` runs the tools with its checks and limits, writes the calls and results into the conversation's text turns (`runtime/chatTurns.ts`), and calls `sample` again. One `sample` call per round.
- **Native.** `sample` runs the page's tools itself: Claude calls a tool, the page's `execute` runs, its result goes back to Claude, and the platform runs further rounds until Claude answers (contract 0.2.99, `sample.d.ts`, `SampleOptions.tools`). One `sample` call per message.

**Decision: keep the app's own loop for 2.5.** The claim check works the same either way, so native brings no honesty gain, and the PRD 5.1 design (tool groups loaded with `useTools`, up to 16 rounds, the prompt refitted each round, a last round without tools) needs control that native does not give. Native stays a measured alternative with a tested adapter, and three findings below would switch it on. Recorded in the PRD, section 5.1.

## What was checked, and how

- The contract 0.2.99 type definitions for `sample` (tools, streaming, `onText`, errors, limits), read in full.
- The current loop: `chatOver` (`runtime/artifact.ts`), `runTurn` and `LIMITS` (`ai/chat.ts`), the tool registry (`ai/tools/index.ts`), the turn text (`runtime/chatTurns.ts`) and the sentence splitter (`ai/sentences.ts`).
- The live results so far ([RESULTS.md](RESULTS.md#run-5-paid-account-desktop-chat), run 5).
- **Built for the spike:**
  - `app/src/runtime/nativeTools.ts`, with unit tests: an adapter that turns the app's per-call handling into `sample`'s `tools: [{name, description, inputSchema, execute}]`. Not wired in. It shows the checks can move into `execute`: calls run one at a time in Claude's order (the platform starts a round's calls together), an error answer reaches Claude as an error and the call carries on, a repeated call stops the message, a result over the contract's 32 KB is refused, and nothing runs after Stop.
  - Two probe tests in `docs/proofs/probe.html`: **7f, tool rounds** (how many rounds a view allows in one call, and whether a thrown error lets the call carry on) and **7g, stop at the first tool call** (the app's own loop's trick: does the call reject `cancelled` with the calls kept). They are the live part, below.

## What the contract says, and how each loop fares

| Point | App's own loop (today) | Native | Source |
|---|---|---|---|
| **Live evidence** | **Never run live.** `__CHAT__` is off in every build, and the probe's tools test (7d) used native execution. 7g now tests it. | One round works in desktop chat, paid: 16 tools, called `echo_3`, answered with its result; 17 refused (run 5). | RESULTS.md run 5; `vite.artifact.config.ts` |
| Streaming | Each round streams through `onText`. | One growing `text` across rounds, "with a blank line between rounds". | `sample.d.ts`, `onText` and `tools` |
| **Claim check per sentence** | Each delta goes through `sentenceSplitter` and `checkChatSentence`; the check context is rebuilt each round with the records the round's tool results named. | Same splitter and check on the same deltas. The blank line between rounds is a sentence end (`sentences.test.ts`, "ends a sentence at a blank line, even without a stop"), so a phrase cut off by a tool call never joins the next round's sentence. `execute` returns before Claude writes the next round, so it can add the records a result named to the check's `sent` set in time. **No difference.** | `ai/chat.ts`, `ai/sentences.ts` |
| Second opinion | One quick call after the stream ends. | Same. | `ai/chat.ts` `secondLook` |
| Tool limits (`LIMITS`: tool calls, 2 per generating tool, repeated call stops) | Counted in the loop. | Can be counted in `execute`, run one at a time (`nativeTools.ts`, tested). | |
| **Rounds** | As many as `LIMITS.rounds` (10 now, 16 in the PRD). | "The platform allows a handful of rounds and makes the last one an answer." Not set by the page; the number is not given. Probe 7f counts it. | `sample.d.ts`, `tools` |
| **Tool groups and `useTools` (PRD 5.1)** | Each round is a new call, so the offered tools can change between rounds. | The tool list is "read once when you call". A tool loaded by `useTools` can't be offered until a new call: native would need the app's loop around it anyway. | `sample.d.ts`, `SampleTool` |
| Pasted turns (#331) | After a fetching tool, later rounds offer only read tools. | The offer can't shrink mid-call; `execute` still refuses the call (same safety, Claude just sees refusals). | `ai/chat.ts` `allowed` |
| A limit reached | One more round with no tools, then Continue. | `execute` can only answer "limit"; the tools stay offered until the platform's last round. | |
| Prompt size | Refitted before every round (`refit`): older turns drop out. | Results pile up within the call; "one call's tool rounds outgrew what Claude can read at once" rejects `prompt_too_large`. Each result at most 32 KB; posting and resume text would need cutting. | `sample.d.ts`, `prompt_too_large`, `SampleTool.execute` |
| **How Claude sees tool use** | Calls and results are written into plain text turns, a wording "our own assumption, not a platform format" (`chatTurns.ts`). The contract warns that scripting assistant turns "makes answers worse"; the risk is Claude writing a tool call as text instead of calling it. | Real tool calls and results. | `sample.d.ts`, `SampleMessage` |
| Cost | Every round is a request that re-reads the conversation so far, on the default tier with thinking first. | The same: "every round is a separate paid request on the viewer's account that re-reads everything so far". No saving per round. | `sample.d.ts`, `tools` |
| Calls and rate limits | Up to `LIMITS.rounds` `sample` calls per message, one after another, plus the second opinion. "Too many calls ... too often" is one cause of `rate_limited`; the threshold isn't given. | One `sample` call per message plus the second opinion. | `sample.d.ts`, `rate_limited` |
| Errors | Per call: `mapAiError` maps codes; a tool's error is a result with `isError`. | A thrown error reaches Claude as "Error: <message>" and the call carries on. `rate_limited` and `not_granted` can arrive between rounds, with `e.text`. Tools that ran stay done. | `sample.d.ts`, `SampleError` |
| Stop | The signal aborts the current call. | "`signal` stops everything": rejects `cancelled`, each running `execute` sees its signal abort. | `sample.d.ts`, `signal` |
| Tool time | No cap of its own. | `execute`'s signal aborts after 150 s. A batch read is already a separate run (#286), so no tool should come close. | `SampleToolContext` |
| Diagnostics and the budget test | One entry per Claude call, with bytes and time (#289, #349). | One entry per message; rounds and their bytes aren't reported. | `ai/chat.ts` `diagnose` |
| Scripted tests and e2e | `runtime/local.ts` scripts each round. | The local runtime would have to call `execute` itself. | |

## Why the app's own loop

1. The claim check, the second opinion, the allow-list and the pasted-turn refusals hold equally in both. There is nothing to gain for the honesty promise.
2. Three parts of the PRD 5.1 design need the loop to own the rounds: `useTools` (the tool list changes mid-message), 16 rounds (more than "a handful"), and the prompt refitted each round. Native would need the app's loop around it for all three, so it adds a second path rather than replacing one.
3. The app's loop is built and has its tests; phase 2 turns it on.

What native does better is real: real tool calls instead of text turns, and one `sample` call per message instead of up to 16. Neither is measured yet. These findings switch phase 2 to native, using `nativeTools.ts`, with the app's loop kept only around it for `useTools`:

- **7g fails on a surface where 7d passes**: the stop at the first tool call does not reject `cancelled` with the calls kept, so the app's loop can't run there.
- **Phase 2 evals show Claude writing tool calls as text**, or answering worse after tool rounds, at a rate the owner won't accept.
- **Live turns hit `rate_limited` within one message** on the app's loop.

## Owner-run checklist

Do this in the same probe runs as [SPIKE-SURFACES.md](SPIKE-SURFACES.md) (#504): the probe plugin from `docs/proofs/careeros-probe`, each surface and plan in that table, fictional data only.

1. Press **7d** (16 tools, then 17) first, so the two loops can be compared on the same surface.
2. Press **7f, Count tool rounds**. Wait for it to finish (a minute or two). Write down:
   - the number of tool calls (the rounds this view allows in one call)
   - whether "a thrown error went back and the call carried on" says true
   - the blank-line count (it should be about one less than the rounds)
   - the total time
3. Press **7g, Stop at the first tool call**. Write down the code it rejected with (it should be `cancelled`), the time after the first tool call, whether `echo_3` was kept, and whether `execute` saw its signal abort.
4. Press **Copy results** and paste them into [RESULTS.md](RESULTS.md) as a new run, as for runs 5 to 10.
5. Fill in the table below.

| Surface and plan | 7f rounds in one call | 7f error carried on | 7g code, ms | Verified |
|---|---|---|---|---|
| Desktop chat, paid | not run | not run | not run | |
| Desktop chat, free | not run | not run | not run | |
| Installed window, paid | not run | not run | not run | |
| Installed window, free | not run | not run | not run | |
| Web, paid | not run | not run | not run | |
| Web, free | not run | not run | not run | |
| Code tab Artifacts pane | not run | not run | not run | |
| Mobile app (iOS or Android) | not run | not run | not run | |

If a row has 7d passing and 7g failing, that is the first switch finding above: open an issue for native execution on that surface before phase 2 turns chat on there.
