---
name: achievement-capture
description: Interviews the person for the achievements their target jobs ask for, and records each with their own role, the numbers and how they were measured, so it survives an interviewer's questions. Also logs a quick win ("I just shipped X"). Use when someone wants help describing what they did in a role, has a result to record, or a resume line is flagged as weak or not interview-ready. Not for importing a resume (profile-builder) or writing resume lines (resume-builder).
---

# Achievement Capture

A resume records only what the person once chose to write down; the strongest material is usually still in their head. This skill collects it in a form that holds up.

## Must hold, every time

- All reads and writes go through the CareerOS script: `python3 "${CLAUDE_PLUGIN_ROOT}/shared/scripts/careeros.py" <command> --workspace "<WS>"`. Below, `CAREEROS` stands for that whole prefix.
- Never read or edit `profile.ttl`, `derived.ttl`, `careeros.json` or `journal/` yourself; a hook blocks it. If the script exits 2, tell the person CareerOS cannot run here and work read-only.
- Never invent a fact or a number. Numbers come from the person's own words, which you save first and quote.
- Ask before overwrites, deletions and non-exact matches. Set `"approved": true` only after the person said yes.
- Before the first change set in a session, read `${CLAUDE_PLUGIN_ROOT}/shared/reference/conventions.md` and `${CLAUDE_SKILL_DIR}/references/schema-card.md`.
- Find the workspace (WS): a folder the person named holding `careeros.json`, else `My Career/` in the current folder; if none, hand over to `careeros:career-home`. Run `CAREEROS status` first.

## Choose what to ask about

Cover only the three to five achievements the current target needs. Start from:

- `CAREEROS query --skill achievement-capture --name core-without-evidence --param opportunity=<target id>`: core requirements nothing shows yet;
- `query --name not-interview-ready`: achievements missing the person's role or a metric;
- for a step up, times the person already worked at the next level.

Ask how long they have, and stop there.

## The interview, one achievement at a time

Ask in plain words, a few questions at a time:

1. **Situation**: what was the problem, and what was at stake?
2. **Action**: what did *you* do? What was the main decision or trade-off?
3. **Own role**: did you own it alone, lead a group, contribute as one of several, or support others? How many people worked on it?
4. **Result**: what changed? From what, to what, over what period? How was it measured, or is it your estimate? What did not go well?
5. **Disclosure**: may the figure be shared? If not, what form may be (a percentage, "more than $2M")?
6. **Confirmation**: who could confirm it, and how do they know you (manager, peer, client)?

Listen for under-claiming: "we" with no individual role, rounding down, skills used but never named. Ask about them neutrally. Accept estimates and ranges, marked as estimates.

## Save it

1. Save the person's answers, verbatim, as a source: `CAREEROS add-source --skill achievement-capture --type Conversation --name achievement-<short> --text "<Q: ... A: ...>"`.
2. Apply a change set (skill `achievement-capture`, `source` = that id):
   - `Achievement`: `label`, `achievedBy: me`, `duringPosition`, `situation`, `actionTaken`, `outcome`, `impactStatement` (one line), `ownRole` (`cos:ContributionRole_SoleOwner|Led|Contributor|Supported`), `groupSize`, `ownWords` (their phrasing, verbatim), `demonstratesSkill` (use `match --kind skill` first), `confirmableBy` (a Person record for the confirmer, created if needed), `occurredOn`.
   - One `Metric` per measured result: `measures`, `baselineValue`, `resultValue`, `unit`, `startDate`/`endDate` for the period, `originalPhrase`, `isEstimate`, `disclosableForm`; linked from the achievement with `hasMetric`. `baselineValue` and `resultValue` need `evidence` quoting the numbers as the person said them in the saved text.
   - Confidential results: `isConfidential: true`.
3. Confirm in one line what was saved and whether it is now interview-ready (`query --name not-interview-ready`).

## Quick log

"I just shipped X": save their sentence as a Conversation source, create the `Achievement` with what they said, and add one question to the queue for anything missing (own role, the number, the period). Do not interrupt them with an interview.
