# Skills and gaps

Plain-words behaviour for the skills work the Career coach does (PRD 6.5, 6.6, 10, 11.5): gaps across jobs, the Skill map and learning plans. How the coach is asked for them is in [chat.md](chat.md) (Skills and gaps).

Everything here is code over the saved jobs, their latest fit reads, the answers about must-haves and the records. Nothing is sent to Claude, and no card or sentence names a course, a provider or a link: the coach has no source for one. The logic is in `domain/gaps.ts` (`gapsAcross`, `gapKind`, `rethinkTargets`) and `domain/skillMap.ts` (`skillMap`), which return ids, counts and kinds; the words are in `features/chat/copy.ts`. `gapKind` reads a requirement's words and proper terms through the honesty layer's `wordsOf` and `properTerms`, which the caller hands in, because `honesty/` sits above `domain/`.

## Gaps across jobs

- Computed by code from every saved job with a fit read: a requirement is a gap when the job's latest read found it "New to you" or "Partly". Left out: standard wording, requirements the read met (or met in another setting), must-haves only the person can say (work authorisation, relocation, on-site days, location, travel, notice), must-haves the person said yes to, and a degree the person said their experience is accepted in place of, for that job.
- The same requirement in two jobs is one gap when its words match, ignoring case, punctuation and spacing. Each gap says how many of the jobs read ask for it: "Must-have in 4 of 6 jobs" (a must-have or core requirement), "Nice to have in 2 of 6 jobs", or both; a job that lists it both ways counts once, as a must-have.
- Must-haves first: most jobs as a must-have, then most as a nice-to-have, then gaps from a job whose role shares a word with the role the person wants (`direction.wants`; words of three letters or more, leaving out "and", "the", "role" and the like), then by words. At most five are listed; the rest are counted ("2 more gaps are on your jobs' fit reads."). Saved jobs with no fit read are said, not counted ("1 saved job has no fit read yet, so it isn't counted.").
- **The kind of each gap**, written out (colour only repeats it), by these rules in order:
  1. **Related work** when a fit read found it "Partly" or "Transferable" and rests on a fact to describe: the first achievement it cites that is not already "your words", else its first position, never a rejected fact. This is the same fact the fit read's "Describe this in your own words" link opens (`domain/related.ts`).
  2. **Usually learned in a role** when its words ask for time in a role: a number of years, "years of", a track record, "proven", managing or leading people or teams, direct reports, seniority, executive, P&L, or a clearance.
  3. **Learnable in weeks** when it asks for familiarity ("familiarity", "knowledge", "understanding", "exposure", "comfort", "basic" first), or names a tool or method (a proper term or acronym) in six words or fewer.
  4. Otherwise **Kind not known**. Code says so plainly rather than guess.
- **Actions, by kind:** "Describe it in my own words" (related work, the primary action), "Make a learning plan" (learnable in weeks) and "Look at other roles" (needs a role). A gap whose kind is not known has none.
- After the card, the coach's sentences: for the first gap with related work, "The nearest you have to one of their asks: <the fact>." citing it, then "Start by describing that in your own words. …"; for a needs-a-role gap that is a must-have in more than half of the jobs read, "<gap> is a must-have in most of your jobs, and it usually comes with a role rather than a course. It may be worth rethinking which roles you target."; and "Each week of a learning plan keeps one search step, so learning doesn't hold up applying."
- "Look at other roles": "Some gaps come only with a role that has them, and no course closes them." and that roles a step closer often ask for them only as a nice-to-have, with the questions card (what role you want next, what you won't accept) and "Open Jobs".
- The card is drawn live. With saved jobs but no fit read: "No fit reads yet" and that gaps come from fit reads, with "Open Jobs"; with reads but no gaps: "No gaps in your fit reads". With no saved jobs the coach says "I work from your saved jobs, and there are none yet. …" and offers no card.

## Skill map

- "What skills do my jobs ask for?", offered after "What can you do?", adds the **Skill map** card, "<n> skills from your facts". It is drawn live.
- Every skill record that isn't rejected is on it, with the facts behind it as chips: the skill, then each achievement that isn't rejected whose words name the skill or one of its other spellings, as whole words ("MySQL" does not name SQL).
- A job asks for a skill when its latest fit read met a requirement citing the skill itself, or citing one of those achievements where the requirement's own words name the skill. "Partly", "Transferable" and "New to you" don't count.
- Two groups, each under its heading: **Your jobs ask for these** (most jobs first, then by name), each with "Asked for by <companies>"; and **In your facts, not asked for yet** (by name). With no skill any read met: "No fit read has met a requirement with one of your skills yet." The card shows five of each group and counts the rest ("3 more skills are in Open.").
- "Open" shows both groups in full in the side panel. "Make a learning plan" starts a plan (below) for the first gap across jobs that is learnable in weeks, named on the card ("The most-asked gap you could learn in weeks: <gap>."); with no such gap the button isn't there.
- With no skills in the facts: "No skills in your facts yet", that skills come from the resume and Profile, and "Open Profile".
- Skill questions in free text ("Is my Python enough?") come in 2.0b.

## Learning plans

The plan itself, its length (2 to 6 weeks) and Claude's wording of its steps are in [plans.md](plans.md) (#341).

- "Make a learning plan" adds the **Learning path** card (#530; before 2.5 the **Learning plan** card, "Three weeks toward <gap>"), titled with the gap, "For the jobs that ask for it: <companies>.", then "I left out courses and links, because I don't have a source for one I'd stand behind." and that hands-on work is worth more in an interview.
- Three weeks from fixed templates, each tied to the gap and its jobs: read how those jobs describe it and write down the tasks; do one small piece of hands-on work; write it down in your own words, to add to the profile and talk about.
- Each week has a **Meanwhile** search step from the person's own jobs (not those closed: accepted, declined, rejected, withdrawn, skipped): week 1 applying to the first job still to apply to that isn't a skip; week 2 asking who people know at a job (the contact the person added on a job, by name, if any); week 3 following up on a job applied to. With no such job, a fixed step of the same kind.
- The plan is its own document (`plans`, model.md). Ticks ("Mark done") and Remove are saved to it. "Open" shows the plan in the side panel; "Remove" folds it to "You removed this plan." with "Undo".
