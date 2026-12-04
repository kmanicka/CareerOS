# From Claude (the inbox on Today)

What Claude found outside the page, in the person's Claude chat or on a coach's schedule, waiting on Today for the person to accept or dismiss (PRD v2.5 5.3, #534; design: [inbox.html](../design/2.5/inbox.html)). The inbox itself, its checks and its clean-up are in model.md (Inbox). Code is `features/inbox/`.

## The card
- "From Claude" is Today's first card, before Coming up, with the lede "Found by Claude in your chat or on a coach's schedule, and checked by CareerOS. Nothing is saved until you accept it." It is hidden when there is nothing to show, and on a break (Today shows only the break line). Until anything has ever been in the inbox (`prefs.inboxUsed`, set the first time an item shows), it shows "Nothing from Claude yet", with an example prompt and "Copy that prompt". It needs the runtime, so Today shows it only when the shell passes one.
- Items are grouped by kind, in this order: Jobs found, Contact steps, Resources, Notes, Events; newest first within a group. Each group says once what Accept does. A briefing gets its own card (#538), not a group.
- Each item shows what the inbox kept: its title, a meta line (where it came from: "From your Claude chat, Friday, Dec 4" or "From the Career coach's schedule, …"; a coach id that isn't one of the person's coaches is never shown as another coach), the posting's or page's own words as a quote, its checked why or note text with a chip for each fact it marks (a chip opens the fact in the canvas), and its link. A contact step's words are code's, from the step kind and the contact ("Reconnect with Priya Shah at Stripe"); Claude picks only the kind. A sentence the claim check dropped shows as "Part of this was left out. See why.", with each rule's words. Items left out whole show once at the end ("1 item from Claude was left out. See why."), each reason in words and never the item's words, with "Dismiss them", which deletes those that have an id.
- Each item has Accept and Dismiss. Their names keep the visible words first, then the item ("Save to Jobs: Senior Backend Engineer · Stripe").

## Accept
Accept runs the same code as the matching card, then marks the item `accepted { at, id }` with the record it became. It turns into a line ("Saved to Jobs: …", "Added to This week: …", "Added to <path>: …", "Added to Network: …", "Kept: …") with "Open it" where there is something to open, a toast says what happened, and focus goes to the line. Accepted items show as lines only on the day they were accepted.
- **Job → Save to Jobs**: `addTarget` with the company, role, location and posted day given, so nothing is read again and Claude is not asked; the posting's text is the job's source. It starts at To apply. A job already saved from the same link is that job ("Already in Jobs").
- **Contact step → Add to This week**: the step's words become the contact's next step, due today, so Network lists it this week. A next step the contact had is replaced.
- **Resource → Add to my path**: the link is added to a learning path as a resource found in Claude chat (`from: 'claude'`, its title and the page's words), to the path the item names, else the one the person picks ("Add to the path", shown when there are several), else the only one. With no path, Accept is off and says to start one on Learn. A link the path has already is that one; a path at its most links says so.
- **Note → Keep**: marks it read; nothing else is written.
- **Event → Add to Network**: opens Add an event (networking.md, Events), filled in with the name, kind, date, time, place as host and link. Only saving that form adds the event and accepts the item; closing it changes nothing.

## Dismiss
Dismiss deletes the item (the design's choice: no dismissed state is kept). A toast says "Dismissed <title>." with Undo, which puts the item back as it was and focuses its Accept. Focus goes to the card's heading.

## The count beside Today
The count goes down as items are accepted or dismissed (shell.md). Each change after the first is said politely ("2 new from Claude", "Nothing new from Claude").

## A coach's briefing (#538, PRD v2.5 9.3)
- Each briefing not yet done is its own card on Today, above From Claude, titled "Your Monday briefing" (the weekday it was written): the coach and when ("Monday, Nov 30, 9:04 AM · on its schedule"), then its parts, each under a rule.
- **Since last time** is code's, never Claude's (a `since` Claude wrote is never shown): from the activity log and the interactions log, between the coach's briefing before and this one, or one run back for its first. "You saved 2 jobs, moved Datadog to Interviewing, confirmed 1 fact, ticked off 1 plan step and logged 2 conversations with your contacts." Jobs moved are named when there are one or two; seeded entries don't count. With nothing, "Nothing changed in CareerOS since the last briefing." (`sinceLastTime` in `domain/briefings.ts`).
- **Due**: the rows that name a contact or saved job the person has, in code's words with a date, never a count of days (design question 6): "Follow up with Sam Patel at Datadog", "Due Monday, Dec 7", with Draft a follow-up; "Interview: Platform Engineer · Datadog" with its date and time and Prepare; "Deadline: …".
- **Next steps**: drawn by code as in a coach turn (`drawStep`), each why as checked. A job's step opens that job or its conversation, a fact's opens it, Add a resume and Review facts open Profile, Take a break opens Settings, a Claude chat step copies its prompt, and the rest start a conversation with the coach.
- **Found**: "2 postings and 1 event, each waiting under From Claude." The items themselves show in their groups.
- "Claude wrote this on your schedule, and CareerOS checked it against your facts." Then **Done with this briefing**, which marks it accepted: it leaves Today, a toast says it stays on the coach's page, and focus goes to the page's heading.

## A run that left no briefing (PRD v2.5 9.4)
- A coach Claude scheduled (`schedule` and `scheduledTaskId`) and that is on runs at its day and time. A run with no briefing from that coach written from 15 minutes before it until 15 minutes before the next run is missed once an hour has passed (runs start a few minutes late; while the Claude desktop app is closed a run waits until it opens, and then its briefing still counts). Only runs after the schedule was written back (the coach's `updatedAt`) and in the last 28 days count; none on a break, during a break that has ended, or before the day the person picked up again (`runsOf`).
- When the latest run was missed, Today shows a note (role note, not an alert) above the briefings: "Your Monday briefing from the Networking coach didn't run. It didn't leave a reason. A schedule runs only while the Claude desktop app is open; if the app was closed, the run happens when it next opens." with "Copy a prompt to run it now" ("Run my CareerOS Networking coach schedule now", which the skill's schedule.md answers) and "Not now", which saves `prefs.missedSeen`: the note comes back only for a run missed after it.
- **Three in a row**: after three missed runs in a row it says "The Networking coach's briefing hasn't run three times in a row. CareerOS won't say so again until a briefing arrives. Check the task in Claude's scheduled tasks, or stop the schedule.", with "Check the schedule" (the coach's editor). Once Not now is pressed after the third, nothing more is said until a run leaves a briefing (`missedToSay`). The run itself can't see its earlier failures, so the skill's prompt has no count of its own.

## Not yet
- The items in the tab each belongs to (Jobs, Network, Learn); a briefing's older entries on the coach's page are not opened in full; desktop notifications.
