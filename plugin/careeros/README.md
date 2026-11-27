# CareerOS

A job search tool that won't lie for you.

CareerOS is a private app for managing a job search, made for people in a career transition. It helps you build your profile, judge which jobs really fit, tailor a resume to a job, and keep track of your applications. It only ever uses what is true about you.

## Open it

After you add this plugin, start a new chat and say:

> open CareerOS

Claude puts CareerOS in your own Claude account and gives you a link. The link is private to you. The first time, Claude may ask your permission; say yes.

- Open it in the Claude desktop app to read job links and import your LinkedIn profile.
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

The plugin holds one skill and one small page (`app/careeros.html`, under 4 KB). When you say "open CareerOS", Claude publishes that page to your account and asks Claude's artifact service to copy the app's two files (`app.js` and `app.css`) into it from the CareerOS release page, which the makers publish and share by link. Nothing is downloaded to your computer. When you first read a PDF or Word file or download a resume, the page loads the open-source libraries pdf.js, mammoth, docx and pdf-lib, at fixed versions, from cdn.jsdelivr.net.

## For testers

Manual check, done by a person after each release:

1. Package the plugin: `npm run package:plugin` in `app` (writes `plugin/dist/careeros.plugin`). Or load the folder in Claude Code with `claude --plugin-dir plugin/careeros`.
2. In the Claude desktop app, open Customize > Plugins > Add > Upload plugin, and choose `plugin/dist/careeros.plugin`.
3. Start a new chat and say "open CareerOS". Confirm Claude reads the small page, publishes it with `app.js` and `app.css` copied from the release page, and gives a link.
4. Open the link. Confirm the first screen ("What are you looking for?") appears. Complete the first-run flow with the Jordan fixture files (in `app/fixtures/jordan`).
5. Raise the version (see "Publishing a release"), publish the new release, and update the plugin.
6. Say "update CareerOS". Confirm the link is the same and the data from step 4 is still there.
7. Say "is CareerOS up to date?" and confirm it answers from the version number.
8. Repeat steps 2 to 4 on a second Claude account, following `proofs/SECOND-ACCOUNT.md`.
9. Record the results in `proofs/RESULTS.md`.

## Publishing a release

For the maintainer. Each release is one artifact in the maintainer's account, shared so anyone with the link can open it.

1. Raise `version` in `app/package.json` and in `plugin/careeros/.claude-plugin/plugin.json` together.
2. In `app`, run `npm run build:artifact`. It writes `release/careeros.html`, `release/app.js` and `release/app.css`, and copies the page to `plugin/careeros/app/careeros.html`.
3. Check it locally: `npm run preview:release` serves the release at http://localhost:5199, and `npm run e2e:release` tests it (needs network).
4. Publish `release/careeros.html` with `release/app.js` and `release/app.css` as its supporting files (published at the paths `app.js` and `app.css`) to the release artifact's URL. For the first release, publish without a URL and keep the link it gives.
5. Share the release artifact so anyone with the link can open it. Without this, other people's publishes cannot copy its files.
6. Put its URL in `plugin/careeros/skills/careeros/SKILL.md` on the `Release:` line between `<!-- release:start -->` and `<!-- release:end -->`.
7. Run `node plugin/check.mjs` from the repo root. It fails while the placeholder URL is still there.

Two rules for every release:

- A release must not need capabilities beyond those the oldest supported plugin passes. People on an older plugin get the new `app.js` the next time they publish or update, with the capabilities their plugin declares.
- A release must never be rolled back to an older data format. Once a newer app has stored data in someone's CareerOS, an older `app.js` may not read it.
