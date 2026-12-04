# From Claude (the inbox on Today)

What Claude found outside the page, in the person's Claude chat or on a coach's schedule, waiting on Today for the person to accept or dismiss (PRD v2.5 5.3, #534; design: [inbox.html](../design/2.5/inbox.html)). The inbox itself, its checks and its clean-up are in model.md (Inbox). Code is `features/inbox/`.

## The card
- "From Claude" is Today's first card, before Coming up, with the lede "Found by Claude in your chat or on a coach's schedule, and checked by CareerOS. Nothing is saved until you accept it." It is hidden when there is nothing to show, and on a break (Today shows only the break line). It needs the runtime, so Today shows it only when the shell passes one.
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

## Not yet
- The items in the tab each belongs to (Jobs, Network, Learn), the empty state shown before the first item ever arrives, and the briefing card (#538).
