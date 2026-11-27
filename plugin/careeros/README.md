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

## For testers

Manual check, done by a person after each release:

1. Install the plugin from the `plugin/careeros` folder in Claude Code.
2. Start a new chat and say "open CareerOS". Confirm Claude gives a link and publishes without printing the page into the chat.
3. Open the link. Complete the first-run flow with the Jordan fixture files (in `app/fixtures/jordan`).
4. Repeat steps 1 to 3 in Cowork, using its add-plugin option.
5. Raise the version in `app/package.json` and `plugin/careeros/.claude-plugin/plugin.json`, then run `npm run build:artifact` in `app`.
6. Say "update CareerOS". Confirm the link is the same and the data from step 3 is still there.
7. Say "is CareerOS up to date?" and confirm it answers from the version number.
8. Record the results in `proofs/RESULTS.md`.
