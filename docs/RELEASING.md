# Releasing CareerOS

For the maintainer and testers. People who use CareerOS do not need this; the plugin's README is for them.

## For testers

Manual check, done by a person after each release:

1. Package the plugin: `npm run package:plugin` in `app` (writes `plugin/dist/careeros.plugin`). Or load the folder in Claude Code with `claude --plugin-dir plugin/careeros`.
2. In the Claude desktop app, open Customize > Plugins > Add > Upload plugin, and choose `plugin/dist/careeros.plugin`.
3. Start a new chat and say "open CareerOS". Confirm Claude reads the small page, publishes it with `app.js` and `app.css` copied from the release page, and gives a link.
4. Open the link. Confirm the first screen ("What are you looking for?") appears. Complete the first-run flow with the Jordan fixture files (in `app/fixtures/jordan`).
5. Raise the version (see "Publishing a release"), publish the new release, and update the plugin.
6. Say "update CareerOS". Confirm the link is the same and the data from step 4 is still there.
7. Say "is CareerOS up to date?" and confirm it answers from the version number.
8. Repeat steps 2 to 4 on a second Claude account, following `docs/proofs/SECOND-ACCOUNT.md`.
9. Record the results in `docs/proofs/RESULTS.md`.

## Publishing a release

For the maintainer. Each release is one artifact in the maintainer's account, shared so anyone with the link can open it.

1. Raise `version` in `app/package.json` and in `plugin/careeros/.claude-plugin/plugin.json` together.
2. In `app`, run `npm run build:artifact`. It writes `release/release.html` (the release artifact's own page), `release/app.js`, `release/app.css` and `release/app.js.sha256`, and writes the personal page to `plugin/careeros/app/careeros.html`.
3. Check it locally: `npm run preview:release` serves the release at http://localhost:5199, and `npm run e2e:release` tests it (needs network).
4. Publish `release/release.html` with `release/app.js` and `release/app.css` as its supporting files (published at the paths `app.js` and `app.css`) to the release artifact's URL, with NO capabilities. For the first release, publish without a URL and keep the link it gives. Never publish `careeros.html` to the release artifact: it must stay a plain page titled "CareerOS release files", with no version tag and no script, so the skill can never take it for someone's CareerOS.
5. Share the release artifact so anyone with the link can open it. Without this, other people's publishes cannot copy its files.
6. Put its URL in `plugin/careeros/skills/careeros/SKILL.md` on the `Release:` line between `<!-- release:start -->` and `<!-- release:end -->`.
7. Run `node plugin/check.mjs` from the repo root. It fails while the placeholder URL is still there.
8. Never open the release page's URL as your own CareerOS. Open your own copy by saying "open CareerOS" in a chat, like anyone else.

Three rules for every release:

- Every app change needs a new plugin version. The plugin's page pins the SHA-256 of the `app.js` and `app.css` it was built with (`integrity` attributes, written by `npm run build:artifact`), and the browser refuses to run any other files. So the release artifact cannot change what runs without a new, reviewed plugin. Publish the release and the plugin from the same build. Someone whose plugin is older than the release gets a page that does not start, and it tells them to update the plugin and then ask Claude to update CareerOS. `node plugin/check.mjs` fails if the page's hashes differ from `release/`, and `npm run e2e:release` checks that a changed `app.js` does not run.
- A release must not need capabilities beyond those the plugin of the same version passes.
- A release must never be rolled back to an older data format. Once a newer app has stored data in someone's CareerOS, an older `app.js` may not read it.

## Generated files in the repository

`npm run build:artifact` writes these files. Each one starts with a "Generated … Do not edit by hand" note. They are committed on purpose:

| File | Why it is committed |
|---|---|
| `release/release.html`, `release/app.js`, `release/app.css` | Publishing a release reads them (step 4 above), and `npm run e2e:release` tests them |
| `release/app.js.sha256` | `plugin/check.mjs` compares it with `app.js`, so a bundle that is out of date with the source fails the check |
| `plugin/careeros/app/careeros.html` | The plugin ships it. The skill publishes it as each person's own page. It pins the SHA-256 of `app.js` and `app.css` |
| The capabilities block in `plugin/careeros/skills/careeros/SKILL.md` | The skill tells Claude which capabilities to declare |

After any change in `app/src`, run `npm run build:artifact` and commit its output with the change. CI rebuilds and fails if the committed pages, styles or skill block differ from what it builds. `.gitattributes` marks these files as generated, so PR diffs collapse them. `app/out/` and `app/test-results/` are build scratch and are ignored.
