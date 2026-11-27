# CareerOS runtime proofs: results

Status: owner-account runs 1 to 3 done (recorded below); second accounts (paid and free) and publishing from Cowork not run yet. The table is filled from those runs; a cell that has not been run says "not run".

## Decision table

Decision values: `works`, `degrades to <what>`, `blocks`. Account columns: write what happened (granted / null / error code).

| Capability | Owner account | Second account, paid | Second account, free | Decision |
|---|---|---|---|---|
| publish-from-skill in Claude Code | not run | not run | not run | not run |
| publish-from-skill in Cowork | not run | not run | not run | not run |
| sample | granted (runs 1, 2); `maxPromptBytes` 262,144 | not run | not run | works (owner only) |
| db | granted (runs 1, 2); largest document 261,130 bytes, 262,154 rejected (`invalid_argument`) | not run | not run | works (owner only) |
| user | granted (runs 1, 2); owner, can write data | not run | not run | works (owner only) |
| desktop install | installed window: `installed`, full API (run 1); inside Claude: `install` only (run 2) | not run | not run | works (owner only) |
| downloads | `saved` (runs 1, 2) | not run | not run | works (owner only) |
| browser read: LinkedIn profile | ok inside the Claude desktop app, signed in (run 3); `server_not_connected` in the installed window (run 1) | not run | not run | works in a chat in the Claude desktop app; degrades to pasted text in the installed window (owner only) |
| browser read: LinkedIn job | not run | not run | not run | not run |
| browser read: Greenhouse | ok inside the Claude desktop app (run 3); `server_not_connected` in the installed window (run 1) | not run | not run | works in a chat in the Claude desktop app; degrades to pasted text in the installed window (owner only) |
| browser read: Workday | no result: still running when copied (run 3) | not run | not run | not run |

Gate (from the task brief): if publishing from a skill fails on both Claude Code and Cowork, or `sample` or `db` is missing on a paid individual plan, stop and tell the owner.

Documented limits to compare against what the probe measures (from the runtime type definitions, version 0.2.99; not measured yet):

| Item | Documented | Measured |
|---|---|---|
| db: largest document | 256 KiB serialized, 32 levels deep (`db.d.ts`) | not run yet |
| db: documents per artifact | 25,000 (`db.d.ts`) | not run yet (probe writes 100 x 20 KB) |
| sample: `limits().maxPromptBytes` | 262144 (`sample.d.ts`) | not run yet |

Note: the brief's 900 KB document is above the documented 256 KiB cap, so the probe expects it to be rejected and also tries 20, 64, 128, 200, 250, 255, 256 and 512 KiB to find the real ceiling.

## How to run (for a non-technical person)

You need the Claude app (desktop app for the browser test), signed in. Do this once per account you are testing, and once in each place you are asked to (Claude Code, Cowork).

1. Get the folder `docs/proofs/careeros-probe` from the person who sent you this. Keep the folder as it is.
2. Install the plugin from that folder:
   - Claude Code: in a terminal, go to the folder that holds `careeros-probe` and run `claude --plugin-dir ./careeros-probe`. This loads the plugin for that session only.
   - Cowork: add the plugin from the folder with the plugin upload or "add plugin" option, as the sender shows you. (The exact Cowork steps were not checked here.)
3. Start a new chat and type: `run the CareerOS probe`
4. Claude will publish a test page and give you a link. Open the link.
5. On the page, press each button from top to bottom. If Claude asks you to allow something, allow it. The storage test can take a minute. For the browser test, use the Claude desktop app, type one page address in the box, press the button, and repeat for: a LinkedIn profile, a LinkedIn job, a Greenhouse job, a Workday job.
6. Press **Copy results**. If the page says copying was blocked, the text is already selected: press Ctrl+C (Cmd+C on a Mac).
7. Paste the text into a message back to the sender, and say which account (owner, paid, or free) and which place (Claude Code or Cowork) you used. Nothing personal is in the text except the page addresses you typed.
8. When done, remove the plugin. Delete the test page from the artifact menu if you like; the storage test cleans up after itself.

If Claude cannot publish the page, send back the exact error message it shows. That is also a result.

## Directory policy findings

Read on 2026-11-26. Pages were fetched through a web fetch tool that returns a model-written summary of each page, not the raw text, so wording below is paraphrased and any decision that matters should be re-checked against the page itself. Pages marked "not opened" were not read.

### Pages opened

- https://claude.com/docs/plugins/submit (opened)
- https://claude.com/docs/directory/publish.md (opened)
- https://claude.com/docs/plugins/pre-submission-checklist.md (opened)
- https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy (opened)
- https://support.claude.com/en/articles/13145338-anthropic-software-directory-terms (opened)
- Not opened: https://www.anthropic.com/aup (Usage Policy, linked from the policy), https://claude.com/docs/directory/submission-status.md, https://claude.com/docs/plugins/platform-support.md, https://claude.com/docs/plugins/build.md.

### Plugins that publish artifacts

- Neither the Directory Policy nor the Directory Terms mention artifacts or generated web pages. The policy summary says it "does not address this directly" (policy URL above). Terms: no mention (terms URL above). I found no rule that allows or forbids a skill telling Claude to publish an artifact. Not verified beyond these two pages.
- Rules that would still apply to a skill that publishes an artifact (policy URL above): sandbox and guardrail evasion is banned (1C); skill and tool descriptions must match what the plugin really does (2B); instructions must be human-readable with nothing hidden or encoded (2G); a plugin must not pull behavioural instructions from external sources (2F); and the developer must own or control any external resource the software retrieves or renders (3F; plugins may use any directory-approved Connector).
- The checklist (pre-submission URL above) says everything a plugin runs must live inside the plugin folder; this is why `probe.html` is copied into `docs/proofs/careeros-probe/`. Non-text binary files, files over 256 KiB (non-image) and over 512 files are "held for a reviewer", so a single-file HTML app is fine in size terms as long as it stays under 256 KiB, or accepts a reviewer hold. The probe page is about 20 KB; the real app, which the plan builds as a single file, must be checked against this limit.
- Unsupported use cases (policy 4): plugins that use AI to generate images, video or audio (except design aids) and plugins that serve ads are excluded without written permission. CareerOS does neither.

### Third-party site automation (LinkedIn, Greenhouse, Workday)

- The Directory Policy does not mention scraping, browser automation, or third-party site terms of service (policy URL above). The Directory Terms say they do not specifically address third-party services or sites beyond privacy (terms URL above). So the directory pages give no explicit permission and no explicit ban.
- Indirect rules (policy URL above): software must comply with the Usage Policy and not infringe others' intellectual property (1A, 1F); it must protect third-party privacy and collect only what its function needs (1D, 1E); and it must not make Claude call external tools or resources unless the user asks (2D). Whether reading LinkedIn pages through the user's own browser fits the Usage Policy was NOT verified: the Usage Policy page (https://www.anthropic.com/aup) was not opened, and LinkedIn's own terms were not checked.
- Data handling disclosures (submit page URL above): the submission form asks whether the plugin reads or stores personal data, whether it sends data to services other than its declared connectors, how long it keeps data, and whether it is for people under 18. A privacy policy link is required for software that collects user data (policy 3A). CareerOS keeps data in the person's own account; this must be stated plainly.
- Security scan (pre-submission URL above): flags behaviour a plugin does not disclose, such as "sends data to an undisclosed destination", hidden code, or changing permission settings. A README must describe everything the plugin runs, sends or fetches.

### Is a version update re-reviewed?

- Yes, automatically. The directory's publish page says plugin bundles are checked "with each new version": every version gets automated validation and a security scan, and a person reviews a new listing before it goes live (https://claude.com/docs/directory/publish.md).
- Submit page (https://claude.com/docs/plugins/submit): the listing keeps serving the last published version until a new one is published. A new version that passes is published according to the plugin's publish setting. Possible settings: a reviewer publishes each version (the default); a reviewer publishes only the first; or the developer publishes the first. Later versions that pass then go live by themselves, unless the plugin is waiting for a reviewer. A new version flagged by the scan can be held for a reviewer; if the security scan fails a new version, later versions also wait until a reviewer clears the plugin. `version` in `plugin.json` must be raised with every release.
- Policy 3H (policy URL above): developers must tell Anthropic about material changes to functionality, tool descriptions, data practices or connected endpoints, and these "may be subject to re-review". "Material" is not defined. The terms say Anthropic can change terms without notice and can remove software at any time (terms URL above).
- Who can submit (https://claude.com/docs/directory/publish.md): Pro, Max, Ultra, Team or Enterprise plans; free accounts cannot submit. The plugin must come from a GitHub repository that is public before the listing goes live. Required for validation: a README of at least 40 words and a LICENSE (pre-submission checklist). The throwaway probe plugin has neither and is not meant to be submitted.

### Not found in the pages read

- Nothing on whether a plugin's skill may pass a `capabilities` value (such as `mcp` with `host:claude_browser`) when publishing an artifact. Not verified.
- No review-time estimate: "Review time isn't fixed" (publish page).

## Raw results

(Paste each account's "Copy results" text here, under a heading such as `### Owner, Claude Code`.)

## Run 1: owner account, installed app window (2026-11-27)

Claude desktop 6.28899.6, macOS, page installed as an app.

| Capability | Result |
|---|---|
| sample | works. Reply in 861 ms. `maxPromptBytes` 262,144; tiers default, complex, quick, inherit; up to 16 tools |
| user | works. Owner, can write data |
| db | works. Largest document 261,130 bytes; 262,154 bytes rejected (`invalid_argument`). 100 documents of 20 KB written in 18.0 s (about 180 ms per write); reading 107 documents took 355 ms; 107 deletes took 19.5 s |
| desktop | works. `install.state()` is `installed`; full desktop API present |
| downloads | works. `saved` |
| browser read | not available in the installed window: `server_not_connected`, "This surface doesn't show Claude's browser yet." Expected; must be re-run inside the Claude desktop app |

What this means for the app:

- Writes cost about 180 ms each and are sequential, so anything that writes many documents (backup restore, a large import, "Delete everything") needs a progress state. Reads are fast.
- One document holds up to about 255 KB, so a 200,000-character source fits in one document unless it is mostly multi-byte text.
- A prompt is capped at 262,144 bytes including instructions, so the 200,000-character source cap is close to the limit for multi-byte text; the too-long check must count bytes.
- Reading links and LinkedIn cannot work in the installed window. The app must say so there and point to opening it inside Claude.

Still to run: browser reads inside the Claude desktop app (LinkedIn profile, LinkedIn job, Greenhouse job, Workday job); a second account (paid and free); publish from Cowork.

## Run 2: owner account, inside the Claude desktop app (2026-11-27)

Same machine and app version, page opened inside Claude (not the installed window).

| Capability | Result |
|---|---|
| sample, user, db, downloads | work, same figures as run 1 (100 writes in 20.5 s) |
| desktop | only `install` is exposed here; state `installed`. The full desktop API exists only in the installed window |
| browser read | works. `host:claude_browser` connected; google.com: navigate 910 ms, `get_page_text` 327 ms, no sign-in wall |

Still to run: browser reads of a LinkedIn profile, a LinkedIn job, a Greenhouse job and a Workday job; a second account (paid and free); publish from Cowork.

## Run 3: browser reads inside the Claude desktop app (2026-11-27)

| Page | navigate | get_page_text | Sign-in wall |
|---|---|---|---|
| Microsoft careers job posting | ok, 1.7 s | ok, 9,804 characters | no |
| LinkedIn profile (the owner's own, signed in) | ok, 1.2 s | ok, 28,690 characters | no |
| Greenhouse job posting | ok, 0.6 s | ok, 10,179 characters | no |
| Walmart careers job posting (Workday-backed) | still running when the results were copied | no result | unknown |

Not yet tried: a LinkedIn job posting, a `myworkdayjobs.com` posting, the LinkedIn `/details/...` pages, and `read_page` (the accessibility tree the LinkedIn reader depends on).

Decision so far: reading job postings by link works; reading the LinkedIn profile page works when the person is signed in to LinkedIn in Claude's browser. The LinkedIn import itself is unproven until the built app runs against the real site.
