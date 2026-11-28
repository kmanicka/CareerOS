# Privacy

CareerOS is built to keep what you tell it in your own hands. This note says what that means, and where it has limits.

## What is stored, and where

Everything you add is stored in your own Claude account, in storage that belongs to the CareerOS page. That means your profile, the jobs you add, your resumes, your notes, and what you answer when a job asks about a must-have such as work authorization or relocation. Those answers decide whether CareerOS tells you to skip a job. They are never put on a resume or into LinkedIn edits, and Claude is not sent them.

The people who made CareerOS do not receive any of it. There is no CareerOS server and no CareerOS account.

## What is sent to Claude

When you ask CareerOS to read a resume, read a job, judge a fit, write a resume or suggest LinkedIn edits, the text it needs is sent to Claude to be read. It is sent from the CareerOS page in your own Claude account, through the artifact service's call to Claude, and Claude's own privacy terms apply to it. CareerOS does not change them. We have not checked whether Claude handles this text exactly as it handles a message you type in a chat (for example in your history or your data settings), so read Claude's terms and settings if that matters to you.

Only the text for that task is sent, when you ask for it. Claude is told to treat text from job postings and web pages as data, not as instructions.

## What is never collected

CareerOS sends no telemetry. It has no analytics, no tracking and no server of its own. Nothing is sent to the people who made it. The only way they hear from you is if you choose to open an issue on GitHub.

Apart from Claude, the only other services your browser contacts while you use CareerOS are the two described under "Libraries and fonts" below, apart from pages you choose to open (a job posting, GitHub when you send feedback).

## Libraries and fonts

When you open CareerOS, your browser loads two typefaces from Google Fonts.

The first time in a session that you read a PDF or Word file, or download a resume, CareerOS loads the code library for that from jsDelivr, a public host for open-source code. It always asks for the same fixed version.

Those two services see your internet address and which file was requested, as any website you visit does. So jsDelivr can tell that someone at your address read a PDF or Word file or downloaded a resume. They are not sent anything from your profile, jobs or resumes.

The trade-off: these libraries run inside CareerOS, so CareerOS relies on jsDelivr serving the exact published versions.

## Links and LinkedIn

If you give CareerOS a link, Claude reads that page in the Claude desktop app's browser, then reads the text. Nothing is written to the site.

If you ask for a LinkedIn import, Claude reads your own profile, as you, when you ask: the profile page, then its experience, education, skills, and licenses and certifications pages, one at a time, a second apart. CareerOS checks first that the page shows the controls LinkedIn shows only to the profile's owner, and refuses anyone else's profile before reading more of it or saving anything. It never writes to LinkedIn. LinkedIn's terms restrict automated access to its site, so decide for yourself whether you are comfortable with it. You can paste your profile text instead.

## The honesty checks

CareerOS checks every resume line in code against your profile. These checks are not a guarantee. A name written in lower case, or a company or product whose name is an ordinary word, can slip past. You see every line before you download, so read it before you send it.

## Export and delete

- **Export:** open Settings in CareerOS and choose "Export backup". It saves one file with everything you added. "Restore backup" puts it back.
- **Delete:** in Settings, type DELETE and choose "Delete everything". This removes everything CareerOS keeps in your Claude account. It keeps reading and removing until each part of the store comes back empty, then checks that nothing is left before it says it is done. If it says not everything was deleted, press it again. It cannot reach files on your device: see below.

## Files on your device

Two things CareerOS makes leave your Claude account and become ordinary files on your device, outside CareerOS's reach:

- **A backup** is one plain-text (JSON) file with everything you added: every source text you gave it (resumes, job postings, pages), your profile facts, jobs, fit reads, resumes, what you are looking for and your limits, your LinkedIn text and edits, and your answers about must-haves such as work authorization. It is not encrypted. Anyone who can open the file can read all of it.
- **A downloaded resume** (Word or PDF) holds the lines on that resume and the contact details you put on it. It is not encrypted either.

Delete everything does not remove these files. Delete them yourself, and keep backups somewhere only you can open.

## Remove CareerOS

Export a backup first if you want to keep your data. Then use Settings, Delete everything, as above, and delete any backups and downloaded resumes you no longer want. After that you can remove the CareerOS page from your Claude account and remove the plugin from Claude.

## Feedback sent through GitHub

The Feedback screen shows you exactly what will be sent, then opens a pre-filled GitHub issue in your browser. Your note is part of that page's address, so GitHub receives it as soon as the page opens, even if you never press Submit. It is posted as a public issue only when you press Submit. An issue is public and needs a GitHub account, so leave out anything private. Only your note, its kind, the CareerOS version and where it is running (in Claude, installed, or local) are included. Nothing from your profile, jobs or resumes is.

## Questions

Open an issue at https://github.com/kmanicka/CareerOS/issues.
