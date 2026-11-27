---
name: skill-gap
description: Answers "should I apply, and how?" for one target job or role - checks eligibility gates first, compares the person with each requirement, finds experience that transfers from another setting, and ends in a recommendation with at most three gaps to act on. Use when someone asks how far they are from a job or role, whether they should apply, if they are qualified or a good fit, what they are missing, or what to work on for a role. Not for recording the posting (target-job) or writing the resume (resume-builder).
---

# Skill Gap

Skill Gap answers "should I apply, and how?" for one target, then shows the detail behind the answer.

## Must hold, every time

- All reads and writes go through the CareerOS script: `python3 "${CLAUDE_PLUGIN_ROOT}/shared/scripts/careeros.py" <command> --workspace "<WS>"`. Below, `CAREEROS` stands for that whole prefix.
- Never read or edit `profile.ttl`, `derived.ttl`, `careeros.json` or `journal/` yourself; a hook blocks it.
- Results are computed by script; you add only judgments, labelled as yours: bridges for skills not held, which gaps to act on, and the recommendation. Never state "you are qualified" or market odds as fact.
- Saving the assessment, goals and actions needs the person's yes (`"approved": true`).
- Before the first change set in a session, read `${CLAUDE_PLUGIN_ROOT}/shared/reference/conventions.md` and `${CLAUDE_SKILL_DIR}/references/schema-card.md`.
- Find the workspace (WS): a folder the person named holding `careeros.json`, else `My Career/` in the current folder; if none, hand over to `careeros:career-home`. Run `CAREEROS status` first.

## Compute

`CAREEROS gap --target <opportunity or role id>` (add `--years N` to change what counts as recent; default 3). It returns every requirement with its result, the level comparison and counts. Results: Met; Held, needs an example; Below level; Not recent; New to you; and for gates Passes / Does not pass / Not stated. Boilerplate is listed but not counted.

If a result depends on a level nobody recorded ("the level held is not recorded"), ask the person: start from "tell me about the last time you did this", then place them against a short description of each level. Save the level as a judgment (`SkillProficiency` `atLevel` with `assessmentSource: cos:AssessmentSource_Self` and `assessedOn` today), then compute again.

## Judge bridges (only for "New to you" items)

`CAREEROS query --skill skill-gap --name bridge-candidates --param opportunity=<target>` lists related skills the person holds. A related skill is only a pointer. A result is **Transferable, with example** only when a named achievement shows the same capability in another setting; otherwise **Possibly transferable**. Write one plain sentence on what carries over and what does not. Ask the person whether they agree and could talk about it for two minutes.

## Report, in this order

1. **Eligibility and limits.** Gates that do not pass, stated first and plainly. Pay, location and arrangement against the person's limits, like with like.
2. **What the person brings.** Met requirements, each with the achievement that shows it.
3. **Level and scope.** Same level, step up, step down or change of track; the role's stated scope against what the person has held (`query --name scope`).
4. **At most three gaps that matter**, each with a response the person chooses: fix before applying; apply and address it in the story; or accept it.
5. **A recommendation**, labelled as your judgment, with reasons: apply now; apply while closing a gap; go through a person, not the portal; aim at a bridge role first; or not this target.
6. **The full table**, on request.

Counts, never one score: "4 of 5 core requirements met, 1 transferable with example". Years of experience is context unless the posting makes it a gate. For a skill the person marked as wanted less (interest 1 or 2), do not propose closing the gap.

## Actions, ranked by the evidence they produce

The task done in the current job; a real outside engagement (freelance, volunteer); a work sample; a course with an assessed project; last, a course alone. For a new field, "talk to one person who does this job" comes early.

## Save, after the person agrees

One change set (skill `skill-gap`, `approved: true`, `source` = a Conversation source holding the person's choices, saved with `add-source --text`):

- a `GapAssessment`: `assessmentOf: me`, `assessesTarget`, `occurredOn` today, `graphRevision` (the `graph_hash` from `status`), `levelComparison`, `routeRecommendation`, each `recommendationReason`, `hasGapItem`;
- one `GapItem` per requirement: `forRequirement`, `gapResult`, `levelWasAsked`, `levelWasHeld`, `supportingAchievement`; for transferable results also `judgedBy: cos:AssessmentSource_Assistant` (or `_Self` if the person proposed it), `bridgeStatement`, `bridgeStatus`; `gapResponse` on at most three items;
- the goals, learning activities and actions the person chose (`SkillGoal` with `targetsSkill`/`targetLevel`, `ActionItem` with `dueDate`).

Later, `query --name latest-gap --param target=<id>` shows the last conclusion; a new assessment measures progress.
