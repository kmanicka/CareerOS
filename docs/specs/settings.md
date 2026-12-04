# Settings

The 2.0 layout: the page header "Settings" with the lede "How CareerOS looks, your conversations, support, your data, and feedback for the maker.", then one card per section, each with its own heading, in this order: Appearance, Conversations, Support, Your data, Delete everything, About the coaches, App, Feedback, Diagnostics, Privacy. One column at every width; nothing scrolls sideways; buttons, the theme choice and the switch are 44px tall.

## Appearance
- "Theme": System, Light or Dark (a group of pressed buttons), with "System follows the light or dark setting of your device." It applies at once as `data-theme` on the root (System removes it) and is saved for the person (meta `prefs`), so it comes back on the next visit (shell.md).
- "Show checks", with "In a conversation, each sentence shows the facts it rests on. The same switch is in every conversation." It is the same saved choice as the switch in a conversation's header (chat.md).
- A choice shows at once. If it doesn't save, it goes back and the page says "That didn't save. Check your connection and try again."

## Conversations
- How many there are ("You have 3 conversations.", "You have 1 conversation.", "You have no conversations.").
- "What a delete keeps" (#311): "Deleting a message, a conversation or all your conversations removes only the messages. These stay:" and a list: Facts, Jobs, Fit reads, Resumes, Plans, Drafts, Contacts, Credentials, Other spellings, Career breaks. Then "Delete everything, further down, removes all of them, your conversations too." The list is `DELETE_KEEPS` in `features/messages.ts`, the same one every delete toast names, so the two can't drift apart.
- "Delete all conversations" (off when there are none) asks first, in the page: "This deletes all 3 conversations and can't be undone. Your facts, jobs, fit reads, resumes, plans, drafts, contacts, credentials, other spellings and career breaks are kept." with "Delete 3 conversations" and "Cancel". Focus goes to Cancel; Cancel changes nothing and gives focus back to Delete all conversations.
- It deletes conversations only, never what is on that list (PRD 6.7): plans and drafts are stored on their own (model.md). Then "Deleted 3 conversations." and the kept list, said to a screen reader too, and focus goes to the section's heading. If one isn't deleted: "Not every conversation was deleted. Check your connection and press Delete all conversations again."
- One conversation is deleted, with Undo, from its own header or the rail (chat.md).

## Pace (#343, PRD 9.6)
- **Quieter mode** (a switch, "On"/"Off"): "One card at a time in each answer, no counts, and one thing on Today. The support lines always stay."
- **Take a break**: "For today", "For a week" or "Until I pick up again"; while on, "You’re taking a break (until <day>)." with "Pick up again". "Pauses Today’s suggestions, the coach’s starter suggestions and follow-up reminders. Nothing is lost, and nothing piles up while you’re away."
- Both are prefs (`quiet`, `breakUntil`; `backFrom` is the day the person picked up again), saved in backups. The conversation's options menu has the same two choices ("Turn on quieter mode" / "Turn off quieter mode", "Take a break" / "Pick up again"). Neither changes the honesty, wellbeing or fairness rules, and neither hides the Wellbeing card or the support lines.

## Support
- Always here (PRD 9.6): "You can talk to someone now" and the fixed lines of the conversation's Support card, in the same order: "In danger right now? Call 911." then "In the US, call or text 988, the Suicide and Crisis Lifeline, at any hour." CareerOS 2.5 is for the US only (PRD v2.5 D2, #505), so there is no country choice here. Fixed words (`SUPPORT_LINES` in `features/messages.ts`), never Claude's.

## About the coaches
- "The coaches aren't people. Their words are set by CareerOS and filled in from your facts. Claude reads your resume, the links you share and each job's fit, and code checks what it finds before you see it." The same words as the chat's info panel, from one string (`COACH_WORDS`), to match PRIVACY.md (#429).

## Your data
- When it opens it reads the records, sources, jobs, fit reads and resumes. Once any of them reaches 80% of the most CareerOS keeps (`CAPS` and `NEAR_FULL` in `runtime/limits.ts`), it says "You're getting close to the most CareerOS can keep. Removing old items you no longer need leaves room for new ones." and lists each count, for example "400 of 500 sources". Below that it shows no counts.
- "Export backup" saves `careeros-backup-YYYY-MM-DD.json` with everything the person has added. When the file saves, prefs `lastBackupAt` becomes today, which Today's 30-day "Back up your data" reminder counts from (today.md); a save that fails or is declined leaves it as it was.
- The address `#/settings?data` (the reminder's "Go to Your data") opens Settings with focus on the Your data heading.
- "Download the backup from before the update" shows when an update at start-up kept a backup in the account (shell.md, Start-up). It saves the latest one in `backups` as `careeros-backup-before-update-YYYY-MM-DD.json`, dated the day it was taken, and says "Saved <name>" (or "The backup didn't save. Try again."). "Restore backup" restores that file like any other. After Delete everything there is none, so it goes.
- "Restore backup" takes a backup file and checks it as soon as it is picked, without touching stored data. A file that is not a CareerOS backup says "That file isn't a CareerOS backup."; one from a newer version says "That backup is from a newer version of CareerOS. Update the app first."; one that cannot be read says "That file couldn't be read." No confirm appears for these.
- For a valid file it says "Keep this window open until it finishes." and asks: "Restoring replaces everything here with the backup." with "Restore" and "Cancel". Cancel changes nothing.
- While restoring, a progress line shows how far it is ("Restoring… 40 of 212") and Settings stays on screen whatever the address becomes; moving to other screens is switched off until it is done. The count is only shown: a screen reader hears "Restoring your backup. This can take a while." once at the start and "Restored." (or that it did not finish) once at the end, not every record.
- What is here is read before anything is replaced. If a write fails partway, it is put back, and the person stays on Settings and sees "The restore didn't finish, so nothing here changed. Check your connection and restore again." If putting it back fails too, they see "The restore stopped partway, so what's here is incomplete. Choose the same backup file and restore again." Either way the chosen file stays chosen, so Restore can be pressed again; a restore over a partial one ends in exactly the backup's contents.

## Delete everything
- The button is off until the person types DELETE. Then it wipes all data, with the same progress line (said once at the start and once at the end: "Everything is deleted.") and the same lock on navigation, and goes to Getting started (`#/start`, see [chat.md](chat.md)) only when the wipe completed.
- Above it: "This removes your resume facts, jobs, fit reads, resumes, answers, conversations, plans, drafts, contacts and career breaks from here, and checks that nothing is left. Backups and resumes you downloaded are files on your device, which it does not touch: delete those yourself. Export a backup first if you might want them back."
- One read of the store returns at most 1,000 items, so the wipe reads each collection again until it is empty (the progress total can grow as it finds more). Then it checks that every collection is empty and every named document is gone. If anything is left, it says "Not everything was deleted…" as below, never success.
- If a removal fails, the person stays on Settings and sees "Not everything was deleted. Check your connection and press Delete everything again." DELETE stays typed, so one more press retries; deleting again over partial data is safe.

## App
- "Install as an app" is shown only when installing is available. When installed, the line "CareerOS is installed as an app." When it is not available here, "Installing as an app works in the Claude desktop app." After a request, refused or not, the state is read again. The version is shown.
- Inside the Claude app's artifact view, when Claude's browser is not available: "Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead."

## Feedback
- Since 2.5 Feedback is a section here, not a page of its own (D9, #511), with the same words and preview ([feedback.md](feedback.md)). Its three kinds are 44px rows. The 2.x address `#/feedback` opens Settings with focus on this section's heading.

## Diagnostics
- A content-free log of CareerOS's calls to Claude, kept in the person's own account (decision A8: no telemetry; model.md, Diagnostics). Under the heading: "A log of CareerOS's calls to Claude, kept in your account: when, which task, how big, how long and how each ended. Nothing you or Claude wrote is in it."
- From the last 7 days (counted back from now): how many calls ("CareerOS asked Claude 12 times in the last 7 days.", or "No calls to Claude in the last 7 days."), each try counted once; then one line per way a call ended other than ok, most first ("2 couldn't finish: rate limited"; the codes read "answer in the wrong shape", "Claude unavailable", "declined", "rate limited", "too long", "failed" and "stopped"). When the entry has a reason (#486), it follows in brackets and counts as its own line: "Claude unavailable (this page has no access to Claude here)" for `no-sample`, "(Claude here cannot write coach replies)" for `no-chat`, "(coach replies are turned off in this version)" for `chat-off`, and "(Claude said sampling_disabled)" for a platform code; then "Sent the most this week" with the three tasks whose prompts held the most bytes ("readResume: 40 KB"). Bytes stand in for tokens.
- "Copy diagnostics" shows first, in the page, exactly the JSON it will copy (every entry kept, oldest first), with "This is exactly what will be copied." and "No text from your profile, jobs or conversations is in it.", then "Copy" and "Cancel". Copy puts that text on the clipboard and says "Diagnostics copied."; if it can't, the preview stays and it says "That didn't copy. Select the text above and copy it yourself."
- "Coach replies written by Claude" (#349), once the log holds a chat turn: every call made inside one turn carries the turn's id (its start time in ms, a number), so the calls of a turn can be counted together: "12 replies: usually 2 calls to Claude each, 4 at most" and "Usually 6.5 KB sent and 2.5 seconds per reply" (medians over the turns kept; refused tool calls don't count). "Copy the reply summary" shows, in the same preview, the JSON it will copy: `turns`, `medianCalls`, `maxCalls`, `medianPromptBytes`, `medianMs`. The owner pastes it into `docs/proofs/RESULTS.md` (TIMING.md, 2.0b).
- "Clear diagnostics" empties the log at once and says "Diagnostics cleared." (or "The diagnostics weren't all cleared. Try again."). Both buttons are off when the log is empty.

## Privacy
- "Your data is kept in your own Claude account. When you ask CareerOS to read or write something, the text that task needs is sent to Claude, under Claude's own privacy terms."
- "These are never sent to Claude:" and a list (#313): Your answers to deal-breaker and must-have questions; Your notice period; Your contacts: their names, companies, roles and private notes; The reason for a career break; A message where you write words of crisis. The list is `NEVER_SENT` in `features/messages.ts`. `PRIVACY.md` lists the same items in the same words, and `features/settings/privacy.test.tsx` fails if one is missing there, or if `PRIVACY.md` has no row for a task in `ai/tasks/versions.json`.
- Under it, links to "What CareerOS can do" (`#/permissions`) and "See a sample" (`#/sample`).
