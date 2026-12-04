# Learn

The Learn tab and a learning path's page (PRD v2.5 section 8.1, #530; design docs/design/2.5/learn.html). The data is in model.md (Learning); the learning plan a conversation makes is in plans.md. What to learn next (#532) and the learning log (#531) join this page later.

## Learn (`#/learn`)

- "Learn", with "What your jobs ask for that you could learn in weeks, your paths, and what you’ve learned so far."
- **Paths in progress**, oldest first: each path's goal (a link to its page), "For <two companies>[ and <n> more]", "<n> hours a week", "Target <Mon D>", a bar and the same in words ("12 of 30 hours · 4 of 9 steps done"; the words carry it, the bar has role progressbar, named "Hours done"), and "Search step this week: <step>" in the Career coach's colour: learning never replaces the search. **Paths you finished** lists paths with every step done, with "Done" in place of the date and no search step.
- With no path: if no saved job has a fit read, "Learning starts from your jobs" and "Open Jobs"; else "No learning paths yet" and "Ask the Skill coach" (a new Skill coach conversation).

## A path's page (`#/learn/<id>`)

- "Learn" back link; the goal as the title; "Toward “<gap>”, asked for by <n> of your <m> saved jobs." when it came from a gap. The menu has "Remove this path": the path goes, Learn opens with "Removed the path <goal>." and "Undo" puts it back.
- **Where it stands:** Done so far (the bar and words), Hours a week with "Change" (a whole number from 1 to 60, checked in place: "Enter a whole number of hours from 1 to 60."), and Target date: today plus the hours left at the hours a week, in whole weeks, with "<n> hours left at <h> a week"; "Done" and "Every step is done." once every step is.
- **Steps, week by week:** "Each week keeps one search step. Learning never replaces the search." This week ("Week <n>, this week") and the next are open, each with its days and hours ("Nov 30 to Dec 6 · 7 hours"), its steps as checkboxes with their hours, and beside them "Search step" and the step from the person's own jobs (the same steps as the conversation's Meanwhile, `searchSteps`). The other weeks fold behind "Week 1 (done) and week 4"; a path past its weeks shows them all. Once a job is Accepted, each week says "You’ve started a job you accepted, so the search steps stop." A tick is saved on the path and logged as a step done (Today's Done so far counts it).
- **What it’s for:** the gap in quotes, and the jobs that ask for it, each a link to the job with its stage.
- **Resources:** each link (opens a new tab), its address, "The page says" and the page's own words when it came from Claude chat, and where it came from ("Added by you, <day>" or "From Claude chat, <day>"). "Links you added, or that came from Claude chat with the page’s own words. CareerOS doesn’t rate them." "Add a link" takes an https:// address and an optional title, checked in place ("Use a full address that starts with https://, …"); nothing typed is lost. At 30 links it says the path holds as many as it can. Never a rating. Links from the inbox (#533) come later.
- A path that isn't there: "This path isn’t here".

## Tests

`features/learn/learn.screen.test.tsx`, `learn.test.ts`, `domain/paths.test.ts`; the axe check in both themes with the keyboard in `e2e/accessibility.spec.ts` (Learn and a learning path).
