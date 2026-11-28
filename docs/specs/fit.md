# Fit read and gaps

Plain-words behaviour for the cases the tests cover. Claude only reads and proposes; code removes anything that rests on nothing, forces the verdict when a must-have is missing, and keeps flattery and scores off the screen. The tracker works fully by hand when Claude is not available.

## What Claude is given
- Every profile record that is not rejected, unreviewed ones included, one per line as `[id] kind: summary`, between fences as data. Rejected records are never sent.
- The job's requirements with their ids and tiers, between fences as data, and what the person wants and their limits when they said (a third fenced block).
- Claude is told to judge only from the records, to say "transferable" only when it names the record that supports the bridge, to recommend skipping as readily as applying, and to give a one-sentence reason. It is told never to give a score, a percentage or a count.

## The answer is checked
- Every requirement gets exactly one item. An item for an unknown requirement is dropped; of duplicates the first is kept; a requirement the answer left out is added as "New to you" with the note "Not assessed".
- Record ids that do not exist or are rejected are removed. A "met", "partly" or "transferable" item left with no record becomes "new", and its note becomes "Not shown in your profile." If the verdict's reason speaks of such a requirement, the reason becomes the plain sentence for that verdict ("This looks worth applying to." and so on).
- Gaps are requirements that are "new" or "partly", never standard wording. Claude's own list of gaps is ignored. Order: a failed must-have first, then core, then also listed; within a group, "new" before "partly". At most three.
- A must-have (gate) that is "new" is a failed gate. It forces the verdict "skip". If the reason does not speak of it, the reason becomes "This job requires <requirement>, and nothing in your profile shows it."
- Code only ever lowers a verdict. "Apply" also needs every core requirement shown: if any core requirement is "new", "apply" becomes "apply with a referral", and the reason becomes that verdict's plain sentence, because a reason written for "apply" no longer fits.
- The reason and each note are fact-checked like a resume line (see honesty.md), except that they may rest on no record. Every figure, spelled-out number, name and role word in them must be in the records the item cites, in the job's own words (role, company, location, pay, requirements) or in what the person wants and their limits. A reason that fails becomes the plain sentence for its verdict; a note that fails becomes "Your profile shows this.", "Your profile shows some of this.", "You have done something like this in another setting." or "Not shown in your profile.", by its result.
- The reason and each note are at most 240 characters, cut at a word boundary with an ellipsis. A note with a percentage, a count out of a total, the word score, "match rate" or ATS is replaced by nothing; such a reason by "This looks worth applying to." / "This looks worth applying to if someone there can refer you." / "This one doesn't fit well enough to be worth your time."

## Reading it
- Given a job with requirements and a profile, "Read the fit" asks Claude and shows the verdict in words: "Apply", "Apply, with a referral" or "Skip this one", with the one-sentence reason.
- Each requirement is under "Must have", "Core" or "Also listed" with its result: "You have this", "Partly", "Transferable" or "New to you". "New to you" is shown as plainly as the rest. A requirement with supporting records has a button that opens them; the records are named as on the profile.
- Standard wording is collapsed, never counted and never a gap.
- At most three gaps are listed under "Work on these".
- No percentage, score, bar or count out of a total appears anywhere.
- The screen shows the latest read with "Read on <date>" and a "Read again" button. Only the latest five reads are kept for each job; older ones are removed when a new one is saved. When any record changed after the read (confirming or rejecting a record counts as a change), or a record the read rests on was removed or rejected, the screen says "Your profile has changed since this read." A rejected record is never listed under "What supports this". Each record listed there shows whether it is confirmed ("Confirmed" or "Not confirmed yet") and its source words, so a verdict that rests on facts nobody has confirmed is plain to see.

## What it does to the job
- Claude can take a minute, so after it answers the job is read again. If it was removed meanwhile, nothing is saved. Otherwise the read is saved, and the job is changed only if its stored tier was set by the app, and then only its tier, reason and next step; anything the person changed meanwhile (status, contact, tier) stays. Reading pasted posting text likewise changes only requirements, questions and empty company, role, location, pay and date.
- When the app set the tier: the tier becomes 1 (apply), 2 (apply with a referral) or 4 (skip), the reason is the fit's reason, and the next step is always one of three fixed steps: "Tailor your resume and apply", "Find someone at <company> who can refer you" or "Nothing to do". Claude is not asked for a next step, and any it gives is ignored, because its prompt holds the posting and a posting must never be able to put an instruction on the person's Today list.
- When the person set the tier, nothing on the job is changed. Claude's reason is shown as "Claude's read: <reason>".

## When it cannot be read
- No profile records (or all rejected): Claude is not asked. The screen says "Add your resume first, so there is something to compare this job with." with a button to the profile.
- A job with no requirements (added by hand): "Paste the posting text to get a fit read." with a paste box that reads the posting into the same job.
- Claude not available, declined, busy or an answer that does not fit: the screen says so in plain words, nothing is saved, and the job and the tracker are unchanged.
- A failed save says "That didn't save. Check your connection and try again."

## Getting there
- A job's row on the Jobs screen links to `#/targets/<id>`. "Back to jobs" returns to `#/targets`. An unknown id says "This job isn't here any more."
