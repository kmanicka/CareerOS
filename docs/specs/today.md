# Today

What needs the person next, in a few calm sections built from what is stored. Never a score or a streak, and nothing red unless something failed (a save that didn't go through).

## The page
- The heading is "Today", with the lede "What is waiting for you, from your jobs, your plans and your facts. Take it one thing at a time."
- **From Claude** comes first, when the inbox has something to show (inbox.md, #534). Then the sections, in this order, each a card with its own heading, shown only when it has something: **What's due**, **Questions waiting**, **This week's plan**, **Facts waiting for you**, **Next steps on your jobs**.
- Today is the person's day in their own time zone. Days are counted from the stored dates (see Status dates in the targets spec), never guessed.

## The steps (what's due, facts a resume relies on, next steps)
These come from one list, `nextActions` in `domain/nextActions.ts`, at most seven items, in this order: facts a resume relies on that are still unreviewed first; then each job's step from its status, by tier (1, then 2, then 3, then 4); then jobs still to apply for, by tier (1, then 2, then 3), each with one action. Each job's step is its one next step (`nextStep`, see One next step in targets.md), so Today, Jobs and the job conversation agree; the words are `actionWords` in `features/messages.ts`. Each item is a link: "Confirm n facts your resume for Company relies on" goes to the profile; the others go to that job. The steps from a status are under What's due, the facts under Facts waiting for you. The Jobs table shows the first three of the same list above it.

### What's due: jobs past To apply
The step follows the status and its dates, in any tier, unless the person typed a step of their own (then that is the step, with " · Company").
- Applied: with no follow-up date, from 7 days after the status was set, "Follow up with Company if you haven't heard back" (nothing before day 7). With a follow-up date, nothing before it, and from that day the same words. A job saved before status dates were kept says the same; with only a follow-up date, from that day, "Follow up with Company: it's the day you set". The rule is `domain/followUp.ts`.
- A follow-up on a job at Applied has "Draft the follow-up" (named "Draft the follow-up for <Company · Role>"), which opens the job's conversation, or starts it, and drafts the follow-up there at once, as its "Draft a follow-up" does (`#/c/new?job=<id>&then=follow-up`; see chat.md).
- Recruiter screen and Interviewing: "Prepare for your recruiter screen at Company" or "Prepare for your interview at Company". With its date: "…: it's tomorrow", "…: it's today"; after the date, "Follow up with Company after your interview" (or "recruiter screen"). No day counts (PRD 6.8).
- Offer stays on Today: without a date, "Decide on the offer from Company, and ask when they need your answer"; with a decide-by date, "Decide on the offer from Company by the date they gave", "… by tomorrow", "… today"; after it, "Check in with Company about the offer: the decide-by date has passed".
- Rejected: for 7 days after the status was set (days 0 to 6), "Company said no this time.", as a quiet line. Then nothing. A rejection with no stored date gives nothing, and a rejected job asks for no facts.
- Accepted, Declined, Withdrawn and Skipped give nothing.
- A date that is not a real day counts as missing.
- A note the person copied (a draft other than a follow-up, read from `drafts`, model.md) for a job still To apply, 5 or more days ago, gives "Follow up on the note you sent about Company, if you haven't heard back", once per job. It opens the conversation the draft was made in, or the job's own conversation once that one is deleted.

### Your jobs: jobs still to apply for
- Every job that isn't over is listed with its verdict (the one verdict, from its latest read, `jobVerdict`) and its one next step, in the same words as the Jobs table.
- On the list of steps: a job that has requirements and no fit read gives "Read the fit for Role at Company". A job whose fit says apply or apply with a referral gives the way in, a resume or not: a contact the person added, else "Ask who you know at Company for a referral" (or ", then apply" for Apply). A step the person typed gives it followed by " · Company"; the read's must-have questions give "Answer a question about a must-have at Company first". A Skip, and a deal-breaker still to answer (asked under Questions waiting), give nothing here.
- A job in tier 3 gives only the "Read the fit" action. A job in tier 4 gives nothing.

## Questions waiting
- Every job that isn't over (not Accepted, Declined, Withdrawn, Skipped or Rejected) with a deal-breaker still to answer (`openQuestions` in `domain/dealBreakers.ts`): none once a deal-breaker has failed, since the job is a Skip whatever the answer. One row per job: its title as a link to the job, what it asks ("Work authorisation: <the job's words>", several joined by " · "), and "Answer" (named "Answer the questions for <title>"), which opens the job's screen, where the deal-breakers are answered.
- The hint: "Only you can answer these. Each answer carries over to other jobs that ask the same."

## This week's plan
- Every First-week plan and every learning plan the person hasn't removed, oldest first, read from `plans` (model.md): the kind ("First-week plan", "Learning plan", "First 90 days"), the title ("This week, gently", "Three weeks toward <gap>", "Your first 90 days at <Company>"), "From the conversation <title>", the steps with their ticks (a learning plan's with their Meanwhile steps, from the person's own jobs; the First-week plan's read by `firstWeekPlan`, with the money line for the person's country and the items ticked from their data showing why, such as "Your resume is in your profile.", as in the conversation, chat.md), and "Open the conversation" (named "Open the conversation with <plan title>"). A learning plan that became a learning path is not listed as a plan (#530).
- Every learning path not done yet, oldest first, read from `learningPaths`: "Learning path", its goal, "Week <n> of the path, in Learn", that week's steps (this week's; past the path's weeks, the first week with a step to do) with their ticks and the week's search step, and "Open the path" (named "Open the path <goal>"). A tick is the same saved change as in Learn and in the conversation, logged as a step done.
- A plan from a conversation the person deleted is kept (model.md) and listed with the rest, with "From the conversation <title>, which you deleted" (its title when the plan was made) and no Open link. Its ticks are saved to the plan like any other.
- A tick here is saved to the plan, the same change a tick there makes, so the conversation shows it and Today shows a tick made there. It shows at once; if the save fails it is put back and the page says "That didn't save. Check your connection and try again.", which can be dismissed.

## Once you've accepted a job (#361)
- When any job is Accepted, the person has started, and Today stops search nudges: Coming up keeps only a decision on another job's offer (that employer is waiting for an answer), with no follow-ups, preparing or copied-note follow-ups; no Only you can answer these, no Your jobs, no facts a resume relies on, and learning plans lose their Meanwhile steps. This week's plan (with a First 90 days plan, plans.md), the count of facts waiting, the backup card and Done so far stay.
- One quiet line says why, under the heading: "You’ve accepted a job, so Today no longer suggests search steps. To see them again, change that job’s status on Jobs."
- Under it, one quiet bridge line for the time before the start date, with no counts and no dates: "Before you start: once it’s safe, tell the other employers your decision, and keep in touch with the people who helped you."
- While This week's plan holds a First 90 days plan, which runs for months, its heading is "Your plans".

## Facts waiting for you
- The facts a resume relies on (above), then "n facts are waiting for you to confirm them." (or "1 fact is waiting for you to confirm it.") counting every fact not yet reviewed, and "Open Profile". Profile's filter is not an address, so this opens Profile as it is.

## Done so far
- Counts shown only above zero, with no streak, and a "Hide this" button that keeps the choice (prefs `hideDone`): facts confirmed, jobs read, drafts copied, plan steps done, jobs applied to, replies and screens booked.
- Every count but jobs read comes from the activity log (model.md, Activity), so removing a job or a conversation doesn't lower it. A fact counts when its last confirm, reject or Undo left it confirmed (an edit leaves it confirmed), and a plan step when it was last ticked, not unticked. A job counts as applied once any status it had was Applied or later (Recruiter screen, Interviewing, Offer, Accepted, Declined or Rejected), as a reply once it reached Recruiter screen or later, and as a screen once it reached Recruiter screen, Interviewing, Offer, Accepted or Declined, even after it was removed. Jobs read counts the jobs with a fit read, as stored; the log has no entry for a read.

## Back up your data
- Every 30 days, one quiet card, "Back up your data", shows above Done so far: "It's a good idea to keep a copy of your data on your device.", a link "Go to Your data" (`#/settings?data`, which opens Settings with focus on the Your data heading) and "Not now". No count of days, no warning colour, no pop-up (#290).
- It shows only when the person has at least one record or job, and both the last backup (prefs `lastBackupAt`, set by Export backup in Settings) and prefs `backupRemindFrom` are 30 or more days ago. `backupRemindFrom` is set to today on the first start with this version (shell.md), so nobody sees it on day one, and "Not now" sets it to today again, so it comes back in 30 days.

## When there is nothing
- Given jobs exist and every section is empty: "Nothing needs you right now."
- Given no jobs: "Add a job you're aiming for", with a button to the Jobs screen. A plan or facts waiting are still shown above it.

## Phone width
- One column; nothing scrolls sideways; every button is 44px tall, and a row's button drops under its text.

## Pace (#343, PRD 9.6)
- **On a break**, Today shows only its heading, "You’re taking a break (until <day>).", "Nothing here will ask anything of you while you’re on a break. Come back whenever you like.", "Coach briefings are paused too. Anything you ask Claude to find in a chat waits here until you’re back." and "Pick up again". No Coming up, follow-up reminders, questions, plans or backup reminder.
- **The day the person picks up again**, Today shows one thing: the first section that has something, with only its first item, under "One thing to start with. The rest can wait." Never an overdue list.
- **Quieter mode** shows one thing the same way, every day, and leaves out "Done so far" (no counts).
