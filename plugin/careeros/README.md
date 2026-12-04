# CareerOS

A job search tool that won't lie for you.

CareerOS is a private app for managing a job search, made for people in a career transition. It helps you build your profile, judge which jobs really fit, tailor a resume to a job, and keep track of your applications. You start in a conversation with the Career coach.

CareerOS gives AI guidance from Claude. It is not a certified coach, therapist or lawyer.

## What you need

- **A Claude account.** CareerOS runs inside Claude, and reading a resume or a job uses your Claude account's usage, like any chat.
- **A Claude plan that can add plugins, free or paid.** CareerOS has been tested on the maker's paid plan and on a second account on the free plan. Claude's usage limits apply, and a free plan's limits are lower.
- **The Claude desktop app** to read job links and your LinkedIn profile, in a chat. Anywhere else, paste the text instead.
- **Built first for tech professionals in the US:** English-language resumes, on US Letter pages.

CareerOS itself costs nothing and is open source (MIT). Any cost is your Claude plan's.

## Open it

After you add this plugin, start a new chat and say:

> open CareerOS

Claude puts CareerOS in your own Claude account and gives you a link. The link is private to you. Claude may ask before it publishes the page to your account; read what it asks and decide. When CareerOS opens, it asks for the permissions listed under "What CareerOS asks for" below. Each one is explained there, with what happens if you say no.

- Reading job links and your LinkedIn profile works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window.
- To give it its own window, open Settings inside CareerOS and choose "Install as an app".

## What CareerOS asks for

CareerOS declares these permissions (Claude calls them capabilities). Each one is used only for what is listed with it, and you can say no to any of them. The same list, with what happens if you say no, is on the "What CareerOS can do" screen inside the app, linked from Settings and from the first screen.

| Permission | Declared as | What uses it | If you say no |
|---|---|---|---|
| Claude | `sample` | Reading your resume, a job posting, a link or your LinkedIn profile into facts you check; the fit read for a job; writing tailored resume lines and LinkedIn edits. Only the text for that task is sent, when you ask for it. It uses your Claude account's usage. | Claude reads and writes nothing. You can still add facts and jobs by hand and see the sample, but there is no fit read and no tailored resume. |
| Storage | `db` | Keeping your profile, jobs, fit reads, resumes, conversations, plans, drafts, contacts, career breaks and answers in your own Claude account, so they are there next time. | CareerOS can't open, because it has nowhere to keep your data. |
| Your account id | `user` | Keeping your data under your own account, apart from anyone else. CareerOS uses only the id. | CareerOS can't open, because it can't tell which data is yours. |
| Install as an app | `desktop`, with `notifications` in the page's desktop manifest | "Install as an app" in Settings, which opens CareerOS in its own window of the Claude desktop app. In that window only, a desktop notification when a coach's briefing arrives, if you turn on "Tell me when a briefing arrives" in Settings. It is off until you do, and it never shows what the briefing says. | CareerOS stays a page in Claude, with no notifications. Everything else works the same. |
| Downloads | `downloads` | Saving a resume as a Word or PDF file, and saving a backup file, to your device. | Files don't save. Your resumes and data stay in CareerOS, where you can still read them. |
| Claude's browser | `mcp`, the `navigate`, `get_page_text` and `read_page` tools of `host:claude_browser` | Opening a job link or a page you add and reading its text, and reading your own LinkedIn profile when you ask. It only opens and reads pages; it never writes to a site. It works in a chat in the Claude desktop app. | Paste the page text instead. Everything else works the same. |

CareerOS asks for nothing else. It has no server of its own, sends no telemetry, and loads nothing from any other site: its typefaces and libraries are bundled into its own files. A resume file you add is read in your browser from the file you pick.

## Update

When a new version of the plugin arrives, start a new chat and say:

> update CareerOS

You get the same link and your data is still there. You can also ask "is CareerOS up to date?"

## Where your data lives

Everything you put into CareerOS is stored in your own Claude account, in storage that belongs to the CareerOS page. It is not sent to the people who made CareerOS. Claude will not read it back or summarise it in chat unless you ask.

## Coach mode in your chat

You can also ask Claude in a chat to work on your search with CareerOS, for example "Use CareerOS to find jobs that match my profile". When you ask:

- Claude reads only the parts of your CareerOS data that request needs, as you, in your own account.
- It never reads your private answers, notice period, contacts' private notes, your network log's notes, career-break reasons or the backups kept in your account. **This is enforced by the skill's instructions, not by code**: the CareerOS page can't filter what Claude reads in your chat.
- It reads your contacts' names, companies and roles when you ask for help with your network, and is told never to put them into a search, a page or any tool outside CareerOS.
- It never sends, applies, posts or books anything for you, and never changes your records. It leaves what it found in CareerOS's inbox, and CareerOS checks each item before you see it under From Claude on Today. Nothing is saved until you accept it.

A coach runs on a schedule only if you ask Claude for that schedule in words. You can pause or delete a scheduled task in Claude at any time. `PRIVACY.md` in the CareerOS repository has the full detail.

To remove your data, open Settings in CareerOS and choose Delete everything. If it says not everything was deleted, press it again. After that you can remove the CareerOS page from your Claude account. Export a backup first if you want to keep your data.

## Get help

Open the Feedback screen inside CareerOS, or open an issue at https://github.com/kmanicka/CareerOS/issues.

## What the plugin contains and fetches

The plugin holds one skill (with a guide for writing to CareerOS's inbox), one small page (`app/careeros.html`, under 4 KB) and the app's two files (`app/app.js` and `app/app.css`). When you say "open CareerOS", Claude checks that the two app files match the fingerprints (SHA-256) the small page names, then publishes all three to your account. Your browser refuses to run any app file that doesn't match, so only the files from this plugin version can run. Nothing is downloaded to your computer. The open-source libraries it uses (pdf.js, mammoth, docx, pdf-lib) and its two typefaces are bundled into those files, so the page fetches nothing from any other site.

Maintainers: how releases are made and tested is in `docs/RELEASING.md` in the CareerOS repository.
