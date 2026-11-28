# Privacy

CareerOS is built to keep what you tell it in your own hands. This note says what that means, and where it has limits.

## What is stored, and where

Everything you add is stored in your own Claude account, in storage that belongs to the CareerOS page. That means your profile, the jobs you add, your resumes, your notes, and what you answer when a job asks about a must-have such as work authorization or relocation. Those answers decide whether CareerOS tells you to skip a job. They are never put on a resume or into LinkedIn edits, and Claude is not sent them.

The people who made CareerOS do not receive any of it. There is no CareerOS server and no CareerOS account.

## What is sent to Claude

When you ask CareerOS to read a resume, read a job, judge a fit, write a resume or suggest LinkedIn edits, the text it needs is sent to Claude to be read. This is the same as typing it into a conversation with Claude. Claude's own privacy terms apply to that text. CareerOS does not change them.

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

If you ask for a LinkedIn import, Claude reads your own profile, as you, when you ask. LinkedIn's terms restrict automated access to its site, so use this only for your own profile and decide for yourself whether you are comfortable with it.

## The honesty checks

CareerOS checks every resume line in code against your profile. These checks are not a guarantee. A name written in lower case, or a company or product whose name is an ordinary word, can slip past. You see every line before you download, so read it before you send it.

## Export and delete

- **Export:** open Settings in CareerOS and choose "Export backup". It saves one file with everything you added. "Restore backup" puts it back.
- **Delete:** in Settings, type DELETE and choose "Delete everything". This removes all your data. If it says not everything was deleted, press it again.

## Remove CareerOS

Export a backup first if you want to keep your data. Then use Settings, Delete everything, as above. After that you can remove the CareerOS page from your Claude account and remove the plugin from Claude.

## Feedback sent through GitHub

The Feedback screen shows you exactly what will be sent, then opens a pre-filled GitHub issue in your browser. Nothing is sent until you press Submit on GitHub. An issue is public and needs a GitHub account, so leave out anything private. Nothing from your profile, jobs or resumes is included.

## Questions

Open an issue at https://github.com/kmanicka/CareerOS/issues.
