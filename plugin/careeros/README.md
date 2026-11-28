# CareerOS

A job search tool that won't lie for you.

CareerOS is a private app for managing a job search, made for people in a career transition. It helps you build your profile, judge which jobs really fit, tailor a resume to a job, and keep track of your applications.

## What you need

- **A Claude account.** CareerOS runs inside Claude, and reading a resume or a job uses your Claude account's usage, like any chat.
- **A Claude plan that can add plugins.** So far CareerOS has been tested only on the maker's own paid plan. Whether it works on the free plan has not been tested yet.
- **The Claude desktop app** to read job links and your LinkedIn profile, in a chat. Anywhere else, paste the text instead.
- **Built first for tech professionals in the US:** English-language resumes, on US Letter pages.

CareerOS itself costs nothing and is open source (MIT). Any cost is your Claude plan's.

## Open it

After you add this plugin, start a new chat and say:

> open CareerOS

Claude puts CareerOS in your own Claude account and gives you a link. The link is private to you. The first time, Claude may ask your permission; say yes.

- Reading job links and your LinkedIn profile works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window.
- To give it its own window, open Settings inside CareerOS and choose "Install as an app".

## Update

When a new version of the plugin arrives, start a new chat and say:

> update CareerOS

You get the same link and your data is still there. You can also ask "is CareerOS up to date?"

## Where your data lives

Everything you put into CareerOS is stored in your own Claude account, in storage that belongs to the CareerOS page. It is not sent to the people who made CareerOS. Claude will not read it back or summarise it in chat unless you ask.

To remove your data, open Settings in CareerOS and choose Delete everything. If it says not everything was deleted, press it again. After that you can remove the CareerOS page from your Claude account. Export a backup first if you want to keep your data.

## Get help

Open the Feedback screen inside CareerOS, or open an issue at https://github.com/kmanicka/CareerOS/issues.

## What the plugin contains and fetches

The plugin holds one skill and one small page (`app/careeros.html`, under 4 KB). When you say "open CareerOS", Claude publishes that page to your account and asks Claude's artifact service to copy the app's two files (`app.js` and `app.css`) into it from the CareerOS release page, which the makers publish and share by link. The small page names the exact fingerprint (SHA-256) of the two files it was made with, and your browser refuses to run any others, so the release page cannot change what runs without a new version of this plugin. Nothing is downloaded to your computer. When you first read a PDF or Word file or download a resume, the page loads the open-source libraries pdf.js, mammoth, docx and pdf-lib, at fixed versions, from cdn.jsdelivr.net.

Maintainers: how releases are made and tested is in `docs/RELEASING.md` in the CareerOS repository.
