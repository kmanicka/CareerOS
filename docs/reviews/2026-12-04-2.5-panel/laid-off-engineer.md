# Laid-off engineer (Kevin Tran): review of CareerOS 2.2.0 (2.5 branch; app/package.json still says 2.2.0)

## Verdict
Closer to worth my time than 2.2. The inbox plus briefings is the first thing ChatGPT can't do: it keeps a record and brings me jobs while I sleep. But the scheduled path is unproven live and needs the desktop app open. The main loop still sits on a surface matrix mostly marked "not run". I'd try it for a week. I wouldn't run every job through it until I see fit reads on 20 postings in minutes, on my actual surface.

## What works
- US-tech-only (PRD 3, Appendix A): the copy, samples (laid-off senior backend eng, PM, OPT grad) and first-week items (COBRA, UI, severance review) are about me. Nothing to wade through.
- "From Claude" inbox (docs/specs/inbox.md): host chat finds postings, I accept or dismiss, nothing saved until I say. Items show the posting's own words as a quote. That beats pasting into ChatGPT.
- Next steps as buttons with a why (agent-turn board, PRD 5.1 suggestNext), and steps naming a nonexistent record are dropped. Less "so what do I do now".
- "Do this in Claude chat" copies a ready prompt (agent-turn board) and says where to paste. Honest about the page's limits.
- Honest limits stated: private collection "enforced by instructions, not by code" (PRD 10.3); contacts sent to Claude by id only (specs/networking.md line 36).

## Findings
| # | Severity | Area | Finding | Evidence | Recommendation |
|---|---|---|---|---|---|
| 1 | Major | Speed / agent loop | Limit is 12 tool calls, 16 rounds per message. Reading 20 saved jobs conversationally could cost many rounds and minutes. No stated latency or cost target. I'd close the tab on a slow "Working" panel. | PRD 5.1 Limits; "While Claude works" board; docs/proofs/TIMING.md | Keep batch job reading as one tool with a progress count, not per-job rounds. Publish seconds per 10 jobs. |
| 2 | Major | Surfaces | `sample` with tools verified live only on desktop chat, paid. Web, mobile, free plan, installed window: "not run". If I'm on claude.ai, I may get the fallback script that 2.5 was meant to replace. | docs/proofs/SPIKE-SURFACES.md table | Don't ship the "Claude decides" claim until the owner's live runs cover web and installed window. |
| 3 | Major | Scheduling | Briefings need the desktop app open; the whole scheduled path is behind an unrun live check. The fallback (briefings on open) is "when I open the app", which is no better than me opening the app. Monday 9:00 is the headline feature. | SPIKE-SCHEDULED.md Decision; PRD 9.5 | Say plainly on the Coaches tab which mode I'm in. Don't demo it as "while you sleep". |
| 4 | Major | Setup friction | Scheduling is copy a sentence, switch to chat, paste, come back. Same for "Do this in Claude chat". Two apps, manual relay. Why not just stay in chat? | PRD 9.1, 5.2 | Accept it, but make the copied prompt one tap and confirm in-app when the task exists. |
| 5 | Minor | Coaches tab | Five built-in coaches, 10 custom, voice presets, charter up to 1,500 chars, tool groups, reads. I don't want to configure coaches while the severance clock runs. I would never open the editor. | PRD 6.2; specs/coaches.md | Good defaults matter more than the editor. Hide the editor behind Edit; make sure the 5 defaults need no setup. |
| 6 | Minor | Network import | LinkedIn Connections.csv import defaults to keep none. After 12 years I have hundreds. Picking rows one by one is slow. | PRD 7.4 | Add filter by company (my saved jobs' companies) and Select all matching, still opt-in. |
| 7 | Minor | Learn | Claude won't name courses or providers in the page; only via chat with a link. For "what should I learn for staff roles" ChatGPT names things instantly. The ranking by jobs asking is better than ChatGPT, though. | specs/learn.md "What to learn next"; PRD 8.3 | Fine. Lead with the ranking in the pitch. |
| 8 | Minor | Privacy | Host chat and scheduled runs can read everything except `private`. Gmail/Calendar read-only connectors are allowed in coach mode. I'm fine, but it must be a clear opt-in per run, since a recurring task keeps its approvals. | PRD 5.2 item 3, 10.3; SPIKE-SCHEDULED.md | Show on the schedule screen which collections and connectors that task may read. |
| 9 | Minor | Release hygiene | app/package.json still reads 2.2.0; open issue #543 buttons not in Figtree. | package.json; gh issue list | Bump before the panel's screenshots go public. |

## Missing for someone like me
1. A time-boxed first run: resume in, a ranked tiered jobs list with skip reasons in minutes. 2.5 changes are about what comes after. I couldn't confirm onboarding speed here.
2. Scale and numbers on the resume: nothing in 2.5 addresses it; I'd want the Learn log's "proposed fact" path to ask for the metric.
3. Runway view: severance date, weeks left, next steps weighted by it. The first-week plan has pieces; not seen tied to the Today list.
4. Evidence the agent beats a good ChatGPT prompt on 20 postings (evals, PRD 12.2, not shown).

## Questions for the owner
1. If the scheduled live check fails, do you ship 2.5 with "briefings on open" as the only path and drop the Monday 9:00 wording?
2. What is the target time for reading 10 jobs through the agent loop, and what happens at the limit?
3. Is shipping with chat on for web and mobile acceptable before the surface matrix is run?

## How I reviewed
Read on paper: docs/reviews/PROTOCOL.md, docs/prd/v2.5.md in full, specs inbox.md, learn.md, coaches.md, networking.md (selected lines), docs/proofs/SPIKE-SCHEDULED.md and SPIKE-SURFACES.md, the open issue list, and the design board docs/design/2.5/png/agent-turn-light.png. The dev server at localhost:5188 was not running, so I did not run the app, time anything or click through. Everything about speed is inferred from limits and spike notes, not measured. Did not read my-trial/. Did not view the other boards or copy.ts files.
