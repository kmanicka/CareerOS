---
name: resume-builder
description: Writes the person's resume from their career graph alone, and gives their answers for job application forms field by field (titles, dates, employers, years per skill, work authorization, notice, pay range to state) - a master resume or one tailored to a target job - checks every line against the records it rests on, and renders plain text, Markdown, Word or PDF. Also produces the application sheet for filling in forms and lists what to fix on LinkedIn. Use when someone asks for a resume or CV, wants it tailored to a job, needs it in a file format, or is filling in an application form and wants their answers. Not for importing an existing resume (profile-builder) or capturing achievements (achievement-capture).
---

# Resume Builder

Resume Builder writes a resume from the graph alone, for the three readers it meets: the parser, the recruiter and the hiring manager.

## Must hold, every time

- All reads and writes go through the CareerOS script: `python3 "${CLAUDE_PLUGIN_ROOT}/shared/scripts/careeros.py" <command> --workspace "<WS>"`. Below, `CAREEROS` stands for that whole prefix.
- Never read or edit `profile.ttl`, `derived.ttl`, `careeros.json` or `journal/` yourself; a hook blocks it.
- **Nothing invented, nothing inflated.** A line may reword recorded facts but never add one, and rewording may not raise ownership, scope or certainty. Every line lists the records it rests on. Titles, employers and dates come from the script, never from you.
- Confidential records, pay and reasons for leaving never appear.
- Before the first draft in a session, read `${CLAUDE_PLUGIN_ROOT}/shared/reference/conventions.md`.
- Find the workspace (WS): a folder the person named holding `careeros.json`, else `My Career/` in the current folder; if none, hand over to `careeros:career-home`. Run `CAREEROS status` first.

## Five steps

1. **Plan.** `CAREEROS resume --sub plan --target <opportunity id>` (omit `--target` for a master resume). It returns the exact header facts, positions with titles and dates at their recorded precision, scope lines, achievements ranked by how well they match the target's core requirements, the approved statements, education, skills held, and which of the target's skills the person holds. If this is the first resume, ask once for preferences (length, how far back to show in detail, whether to show graduation years, regional convention) and save them: `CAREEROS resume --sub prefs --param years_in_detail=10 --param show_graduation_years=false ...`.
2. **Draft.** Write a JSON file in the scratch area:
   ```json
   {"target": "<id or null>",
    "summary": [{"text": "...", "restsOn": ["stmt-...", "pos-..."]}],
    "highlights": [{"text": "...", "restsOn": ["ach-...", "metric-..."]}],
    "positions": {"pos-...": [{"text": "...", "restsOn": ["ach-...", "metric-..."], "reframed": false}]},
    "skills": ["SQL", "..."]}
   ```
   - The **top third**: the positioning statement for this target (`statements.Positioning`; if none exists, draft one with the person and save it as an `ApprovedStatement` after their yes), a two or three sentence summary, then up to three evidenced highlights. For a career changer these lines tell the reader how to read the history below.
   - **Bullets** start from the person's `ownWords`. Lead with achievements that match core requirements. About five for recent roles, one or two for older ones. Vary line shapes. A number only where a metric exists.
   - **Ownership**: "led", "owned", "drove", "managed" only where the achievement's own role is Led or Sole owner.
   - **Transferable** experience is named as what it was, with the bridge in plain words; mark such lines `"reframed": true`.
   - **Posting terms** only for skills the person holds (`target.skills_held`); never copy the posting's sentences.
3. **Check.** `CAREEROS resume --sub check --draft <file>`. Fix every failing line by rewording from the records or removing it, never by changing the records, and check again until it passes. Warnings (stock wording, long lines) are yours to weigh.
4. **Second pass.** `CAREEROS resume --sub evidence --draft <file>` and give its output to the `careeros:line-auditor` agent, which sees only the lines and their records. Fix what it lists as unsupported, then check again.
5. **Show, confirm, render.**
   - Show the resume as plain text in the conversation first. Point out reframed lines and ask the person to confirm each.
   - `CAREEROS resume --sub confirm-list --draft <file>`: one list of facts an employer can verify and ownership claims not yet confirmed. For each one the person confirms, apply `{"op": "review", "claim": "<id>", "state": "Confirmed"}`; for ownership, create a `Claim` about the achievement (`claimProperty: cos:ownRole`, `claimedResource` = the recorded role, `derivedFrom` = a Conversation source of their confirmation, `claimOrigin: cos:ClaimOrigin_OwnStatement`, `reviewState: cos:ReviewState_Confirmed`), with `approved: true`, skill `resume-builder`. Anything not confirmed stays marked "confirm before sending".
   - When the resume is going to an employer: `CAREEROS resume --sub render --draft <file> --formats txt,md,docx,pdf`. Word and PDF are written from the same checked draft, and the text is read back out of them; a failed read-back means a parser would misread it, so report it.
   - `CAREEROS resume --sub save --draft <file> --source <conversation source id>` records the resume and its lines, so an application can record which version was sent. If the person edits the file by hand later, it is no longer checked: say so.

## Before it goes out

- `CAREEROS resume --sub linkedin-diff`: factual differences between the graph and the saved LinkedIn data (employers, titles, dates). Give the person the list to fix on LinkedIn.
- `CAREEROS application-sheet --target <id>`: every position and qualification field by field, years per required skill computed by script, the screening answers and the pay range they chose to state, for copying into forms. Demographic questions are theirs alone; never store answers to them.

## Structure rules the renderer applies

Reverse-chronological, never skills-first. Standard headings. One line per position: title (the official title, with the working title in brackets when they differ), employer, city, month and year (or year only, as recorded). A scope line under recent roles. Contract work labelled; work through an agency names it. Older roles compressed under "Earlier experience". Contact details in the body. No tables, columns or icons.
