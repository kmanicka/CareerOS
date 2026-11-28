# Settings

## Your data
- "Export backup" saves `careeros-backup-YYYY-MM-DD.json` with everything the person has added.
- "Restore backup" takes a backup file and checks it as soon as it is picked, without touching stored data. A file that is not a CareerOS backup says "That file isn't a CareerOS backup."; one from a newer version says "That backup is from a newer version of CareerOS. Update the app first."; one that cannot be read says "That file couldn't be read." No confirm appears for these.
- For a valid file it says "Keep this window open until it finishes." and asks: "Restoring replaces everything here with the backup." with "Restore" and "Cancel". Cancel changes nothing.
- While restoring, a progress line shows how far it is ("Restoring… 40 of 212") and Settings stays on screen whatever the address becomes; moving to other screens is switched off until it is done.
- If a write fails partway, the person stays on Settings and sees "The restore stopped partway, so what's here is incomplete. Choose the same backup file and restore again." The chosen file stays chosen, so Restore can be pressed again; a restore over a partial one ends in exactly the backup's contents.

## Delete everything
- The button is off until the person types DELETE. Then it wipes all data, with the same progress line and the same lock on navigation, and goes to the first-run flow only when the wipe completed.
- Above it: "This removes your resume facts, jobs, fit reads, resumes and answers from here, and checks that nothing is left. Backups and resumes you downloaded are files on your device, which it does not touch: delete those yourself. Export a backup first if you might want them back."
- One read of the store returns at most 1,000 items, so the wipe reads each collection again until it is empty (the progress total can grow as it finds more). Then it checks that every collection is empty and every named document is gone. If anything is left, it says "Not everything was deleted…" as below, never success.
- If a removal fails, the person stays on Settings and sees "Not everything was deleted. Check your connection and press Delete everything again." DELETE stays typed, so one more press retries; deleting again over partial data is safe.

## App
- "Install as an app" is shown only when installing is available. When installed, the line "CareerOS is installed as an app." When it is not available here, "Installing as an app works in the Claude desktop app." After a request, refused or not, the state is read again. The version is shown.
- Inside the Claude app's artifact view, when Claude's browser is not available: "Reading links works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window. You can paste the page text instead."

## Privacy
- "Your data is kept in your own Claude account. What you add is sent to Claude to be read, under Claude's own privacy terms."
