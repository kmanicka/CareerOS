# Settings

## Your data
- "Export backup" saves `careeros-backup-YYYY-MM-DD.json` with everything the person has added.
- "Restore backup" takes a backup file, says "Keep this window open until it finishes." and asks first: "Restoring replaces everything here with the backup." with "Restore" and "Cancel". Cancel changes nothing.
- A file that is not a CareerOS backup says "That file isn't a CareerOS backup."; one from a newer version says "That backup is from a newer version of CareerOS. Update the app first."; one that cannot be read says "That file couldn't be read."
- While restoring, a progress line shows how far it is ("Restoring… 40 of 212"), and moving to other screens is switched off until it is done.

## Delete everything
- The button is off until the person types DELETE. Then it wipes all data, with the same progress line and the same lock on navigation, and goes to the first-run flow.

## App
- "Install as an app" is shown only when installing is available. When installed, the line "CareerOS is installed as an app." The version is shown.
- Inside the Claude app's artifact view, when Claude's browser is not available: "Reading links and LinkedIn works when CareerOS is open inside the Claude app."

## Privacy
- "Your data is kept in your own Claude account. What you add is sent to Claude to be read, as in any conversation."
