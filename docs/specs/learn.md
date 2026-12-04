# Learn

The Learn tab and a learning path's page (PRD v2.5 section 8.1, #530; design docs/design/2.5/learn.html). The data is in model.md (Learning); the learning plan a conversation makes is in plans.md. The learning log and proposed facts are PRD v2.5 section 8.2 (#531). What to learn next (#532) joins this page later.

## Learn (`#/learn`)

- "Learn", with "What your jobs ask for that you could learn in weeks, your paths, and what you’ve learned so far." and "Add to the log" in the header.
- **Paths in progress**, oldest first: each path's goal (a link to its page), "For <two companies>[ and <n> more]", "<n> hours a week", "Target <Mon D>", a bar and the same in words ("12 of 30 hours · 4 of 9 steps done"; the words carry it, the bar has role progressbar, named "Hours done"), and "Search step this week: <step>" in the Career coach's colour: learning never replaces the search. **Paths you finished** lists paths with every step done, with "Done" in place of the date and no search step.
- With no path: if no saved job has a fit read, "Learning starts from your jobs" and "Open Jobs"; else "No learning paths yet" and "Ask the Skill coach" (a new Skill coach conversation).

## The learning log (#531)

- **Your learning log**, after the paths: "What you learned or built: <n> hours since <Mon D>.", then each line newest first (by day, then when it was added): the day and the hours beside it (stacked above at narrow widths), what, and under it the link (its address without https://, opens a new tab) and the path's goal when it has one. "Add to the log" again at the card's foot. With nothing logged: "Learned or built something already? Add it to the log. A finished project or a passed exam can become a fact on your profile, once you confirm it."
- **Add to the log** opens a drawer: Date (today to start), Hours (halves: "2", "2.5" or "2,5", more than none, at most 24), What you learned or built (up to 300 characters, kept as one line), Link (optional; https only), Path (None or one of the person's paths; shown when there is one), and "It’s a finished outcome: offer it as a fact for my profile" (off to start) with what that means under it. Checked in place: each field says what to fix ("A link needs to start with https://", …), a banner says "Not saved yet: fix what’s marked. Everything else is kept.", focus goes to the first field marked, and nothing typed is lost. A failed save says so in the drawer, which stays open. Saved: the drawer closes and says "Added to your log." (or "… The fact waits for your OK there.").
- **A proposed fact (honesty).** Offered as a fact, the line also saves an achievement in the person's own words: its text and quote are the log's `what`, its source is the one source of what they typed ("Typed by you", `domain/typed.ts`, shared with Profile), and its review is `unreviewed`. It is never confirmed for them. Like any fact waiting for their OK it is never used in a resume or a claim until confirmed (a line resting on it `needsConfirm`), and Profile lists it with the rest. Under the line, in the dashed needs-your-OK style: "Needs your OK", "Offered as a fact for your profile", the words, "Until you confirm it, it’s never used in a resume or a claim." and:
  - **Confirm the fact**: the record is confirmed (`fact-confirmed` logged; Done so far counts it); "Confirmed. It’s on your profile now." The line then shows "Confirmed" and "On your profile".
  - **Edit the words**: the words in place ("The fact, in your words", up to 300 characters; empty says "Write the fact in up to 300 characters."). Saved, the fact's text and quote become the new words, added to the same typed source; it still waits for the person's OK. The log line keeps its own words.
  - **Keep it in the log only**: the line stops pointing at the fact, then the fact is removed; "Kept in the log only. It isn’t offered as a fact." with Undo, which offers it again as it was.
  - A fact rejected on Profile, or gone with its source, leaves the line as the log only.

## A path's page (`#/learn/<id>`)

- "Learn" back link; the goal as the title; "Toward “<gap>”, asked for by <n> of your <m> saved jobs." when it came from a gap. The menu has "Remove this path": the path goes, Learn opens with "Removed the path <goal>." and "Undo" puts it back.
- **Where it stands:** Done so far (the bar and words), Hours a week with "Change" (a whole number from 1 to 60, checked in place: "Enter a whole number of hours from 1 to 60."), and Target date: today plus the hours left at the hours a week, in whole weeks, with "<n> hours left at <h> a week"; "Done" and "Every step is done." once every step is.
- **Steps, week by week:** "Each week keeps one search step. Learning never replaces the search." This week ("Week <n>, this week") and the next are open, each with its days and hours ("Nov 30 to Dec 6 · 7 hours"), its steps as checkboxes with their hours, and beside them "Search step" and the step from the person's own jobs (the same steps as the conversation's Meanwhile, `searchSteps`). The other weeks fold behind "Week 1 (done) and week 4"; a path past its weeks shows them all. Once a job is Accepted, each week says "You’ve started a job you accepted, so the search steps stop." A tick is saved on the path and logged as a step done (Today's Done so far counts it).
- **What it’s for:** the gap in quotes, and the jobs that ask for it, each a link to the job with its stage.
- **Resources:** each link (opens a new tab), its address, "The page says" and the page's own words when it came from Claude chat, and where it came from ("Added by you, <day>" or "From Claude chat, <day>"). "Links you added, or that came from Claude chat with the page’s own words. CareerOS doesn’t rate them." "Add a link" takes an https:// address and an optional title, checked in place ("Use a full address that starts with https://, …"); nothing typed is lost. At 30 links it says the path holds as many as it can. Never a rating. Links from the inbox (#533) come later.
- A path that isn't there: "This path isn’t here".

## Tests

`features/learn/learn.screen.test.tsx`, `learn.log.test.tsx` (the log and proposed facts, with the honesty checks), `learn.test.ts`, `domain/paths.test.ts`; the axe check in both themes with the keyboard in `e2e/accessibility.spec.ts` (Learn, a learning path, Add to the log with a problem, and a fact that needs your OK).
