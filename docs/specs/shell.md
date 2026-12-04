# The app shell

The 2.0 frame (PRD §6.1), built on `AppShell` in `ui/`: the rail, the main area and the canvas. `src/Shell.tsx`.

## Start-up
- `App.tsx` opens the runtime and reads the store once; if it can't, it says "CareerOS can't reach your saved data here. Open it in the Claude app and try again." with Try again.
- Then, before any screen reads data, it brings older stored data up to this version (`pending` and `migrateStore`, model.md, Schema and migrations). An empty store is marked current at once and nothing is shown.
- Then it tidies runs (model.md, Runs): a run left by a tab that is gone waits for Continue, and old ended runs are removed. If that fails, the app opens anyway.
- With steps to run on stored data (1.x data has no `schema` document), a full page says "Updating your data…" with a progress line ("Updating… 1 of 2", counting steps). A screen reader hears "Updating your data. This can take a while." once at the start and "Your data is updated." once at the end. The account backup is saved first.
- If the backup or a step fails, the app does not open on half-updated data. The page says "CareerOS couldn't finish updating your data. Nothing was lost. Check your connection and try again." (said to a screen reader once) with Try again, which starts again and resumes at the step that did not finish.
- After an update, Shell shows once: "We backed up your data, then updated it for this version. The backup is kept in your account, under Settings > Your data." with OK. Only an update keeps a backup in the account, so it shows while the latest one in `backups` is not the one whose notice was dismissed (prefs `updateSeen`). OK saves that, so it does not show again; a later update's backup shows it again. With no backup (a new person, or after Delete everything) it never shows.
- After the format 4 migration (#510), someone whose answer to "Where are you searching?" was another country also sees, below it: "CareerOS now focuses on tech jobs in the US. Your data is kept." in bold, then "Your facts, jobs, contacts and plans are all here. Advice on work permits, pay and support now follows US rules." with its own OK, as the us-tech board shows. It shows while prefs `usNote` is true, which the migration sets; OK sets it false, so it never shows again. A region named by its first line holds it. Restoring a backup file from before 2.5 that names another country shows it too.
- At start, if prefs `backupRemindFrom` is missing, Shell sets it to today, so Today's 30-day "Back up your data" reminder (today.md) starts counting then and nobody sees it on day one.

## The rail

- At the top, the brand "CareerOS". Then the pages lead, since they are where the work lives in 2.5 (nav board, #511): under "Main" (a navigation landmark), the pages from `nav.ts`, in order: Today, Jobs, Network, Learn, Coaches, Profile, Settings. Jobs shows how many jobs there are once there is one. The page shown is marked current; a job counts as Jobs, a contact's page as Network, the permissions screen as Settings.
- Today shows the count of new items from Claude, once there is one: an accent pill whose number is hidden from screen readers, who hear "Today, 3 new from Claude" (the words sit inside the link's label, so no space comes before the comma, #538). None at zero (not a "0"), none while it is not known, and it stops at 99+ (heard as the full number). The inbox (PRD 2.5 section 5.3, #533) gives the count: items that passed its checks and aren't accepted yet (`newCount` in `ai/inbox.ts`), read again with the rail after each write. Each change after the first is said politely through the announcer ("2 new from Claude", or "Nothing new from Claude" at zero), since the number itself is hidden from screen readers (#534). On a break there is none: the items wait uncounted. At start-up the shell runs the inbox's clean-up (`cleanInbox`, docs/specs/model.md, Inbox).
- Under a rule, "New conversation", which opens `#/c/new`, then under "Conversations" (a navigation landmark), the conversations grouped as Topics and Jobs, most recently updated first. Each shows the coach's initial, the title and the coach's role name, links to `#/c/<id>`, and the one shown is marked current. With no conversations the group is left out.
- Beside each conversation, a menu button named "Options for <title>" (44px, always shown) with "Delete conversation" (see Deleting a conversation in [chat.md](chat.md)). Deleting one that is not open keeps the page and moves focus to New conversation; Undo on the toast puts it back and focuses its link in the rail. While Settings restores or deletes everything, these are off too.
- The rail is read again after every write, so a new conversation, a renamed or deleted one, or a new job shows at once.

## The main area

- Shows the screen for the address.
- Learn (`#/learn`) shows its title and one line about what it will hold, until its phase lands (PRD 2.5 section 8). Network (`#/network`, a contact's page `#/network/<id>`, networking.md) and Coaches (`#/coaches`) are built.
- The 2.x Feedback address, `#/feedback`, opens Settings with focus on its Feedback section (D9).
- The home address (`#/`, or none) opens the most recent conversation. With no conversation yet, a new person (no sources, records or jobs, and 1.x setup not skipped) goes to Getting started (`#/start`); anyone else gets Today there. `#/today` is always Today. `#/jobs` opens Jobs, the same as `#/targets`; any other address that isn't the app's opens Today. After a write, the home address redirects only once the rail has been read again, so it never opens a conversation that was just deleted.
- The 1.x screens work in it unchanged and scroll on their own; a conversation fills it and scrolls its log.
- "Skip to content" is the first thing on the page and moves focus to the screen's heading.
- A new address moves focus to its heading once the screen has drawn it.
- Only the home address redirects. A new person who opens another page by its address (Profile, Jobs, Settings) gets that page, so nobody is held in setup.
- When a list comes back as full as one read allows, a banner says "CareerOS has more saved items than it can show at once. Export a backup and tell us."
- While Settings restores a backup or deletes everything, Settings stays on screen whatever the address, and every rail link and New conversation are turned off.
- The gallery (`#/gallery`) is only in development.

## The canvas

- Any screen opens it with `useCanvas()` (`features/canvas.ts`): with a fact id, or with its own title and content.
- A fact shows what it says, its state, the words it was read from and their source, and Confirm, Edit and Reject (Bring back for a rejected fact). These save the same way as on Profile, and every chip that cites the fact follows.
- At 1200px and up it is a third column (a complementary region); below that it is a modal dialog over the page with a scrim, a full sheet on a phone. Escape or the close button closes it, and focus goes back to what opened it. A new address closes it.

## Narrow screens

- Under 768px the rail is a drawer behind a menu button ("Open conversations"), with "CareerOS" beside it. It is a modal dialog while open; Escape or the scrim closes it and focus returns to the button; picking a conversation or a page closes it.
- A bottom bar, "Main sections", holds the first four pages in the rail's order (Today, Jobs, Network, Learn), each a 44px target with Today's count on its icon, then More. More is a menu button (`aria-haspopup="menu"`, `aria-expanded`) that opens a menu above the bar of Coaches, Profile and Settings, each 44px; arrow keys, Home and End move in it, and Escape or a tap outside closes it and focus goes back to More. While one of those pages shows, More is in the accent colour, its name adds ", showing Coaches", and the page is marked current in the menu.

## Theme

- The person's theme (System, Light or Dark, chosen in Settings) is read with the rail and applied as `data-theme` on the root; System removes it, so the theme follows the device. It is read again after every write, so a restore or Delete everything applies its theme too.
