---
name: careeros
description: Opens CareerOS, a private app for managing a job search: build your profile, judge which jobs fit, tailor a resume, track applications. Use when someone wants to open, install, set up or update CareerOS, or asks for help with a job search or resume after a layoff or career change.
---

# CareerOS

CareerOS is a private app for managing a job search: the person builds a profile, judges which jobs fit, tailors a resume and tracks applications. It runs as a private artifact (a page) in the person's own Claude account.

This skill opens CareerOS for the first time, updates it, checks whether it is up to date, and explains how to remove it. The person may not be technical: use plain words and no jargon.

Publish only when the person asks to open, set up or update CareerOS. If they only ask for help with a job search or a resume, offer CareerOS in one line and wait.

## Fixed inputs

- **Page file:** `${CLAUDE_PLUGIN_ROOT}/app/careeros.html`. It is a small page (under 4 KB) that starts the app. Read it in full before publishing it: the Artifact tool requires that, and here it is quick.
- **Release artifact:** the app itself (`app.js` and `app.css`) is published once by the makers of CareerOS in a release artifact that anyone with the link can open. Its URL is called `RELEASE_URL` below and is this one:

<!-- release:start -->
Release: https://claude.ai/artifact/9aFnj3BDiNiX5o4WrH1m4M
<!-- release:end -->

- **Icon:** `briefcase`
- **Description:** `Your job search in one private place.`
- **Files map:** every publish of the page passes this `files` value, so the platform copies the two app files from the release artifact into the person's artifact, on the server, without downloading them:

```
{
  "app.js": {"artifact": RELEASE_URL, "path": "app.js"},
  "app.css": {"artifact": RELEASE_URL, "path": "app.css"}
}
```

  Replace `RELEASE_URL` with the URL on the `Release:` line above, as a string.

- **Capabilities:** exactly this object. It is the same one the app declares. The Artifact tool requires the `artifact-capabilities` skill to be loaded before it is passed `capabilities`, so load that skill first whenever you pass them.

<!-- capabilities:start -->
```json
{
  "sample": {},
  "db": {},
  "user": {},
  "desktop": {},
  "downloads": true,
  "mcp": {
    "servers": [
      {
        "server": "host:claude_browser",
        "tools": [
          "navigate",
          "get_page_text",
          "read_page"
        ]
      }
    ]
  }
}
```
<!-- capabilities:end -->

## How to tell a CareerOS page

A CareerOS page is titled exactly "CareerOS" and its page contains `<meta name="careeros-version"`. A page titled CareerOS without that tag is not ours: never publish over it, and do not treat it as CareerOS. The release artifact (the Release URL above) is never the person's CareerOS, even if it is in their list.

## Opening CareerOS for the first time

0. **Check what CareerOS needs.** CareerOS is published with the Artifact tool and keeps its data with the artifact capabilities above. If you have no Artifact tool here, stop and tell the person plainly: "CareerOS needs Claude's artifacts, which aren't available here. It needs a Claude account whose plan can add plugins and publish artifacts; so far it has been tested only on a paid plan. Try again in the Claude desktop app." Do not try any other way of hosting the app. Otherwise, tell them in one line before you publish: "CareerOS runs in your own Claude account and uses its usage. Reading job links and your LinkedIn profile works in a chat in the Claude desktop app; anywhere else you can paste the text." If a publish later fails because a capability is not allowed on their plan, give the exact error text and say the same thing about the plan.
1. **Look for an existing copy.** List the person's own artifacts (Artifact tool, `action: "list"`, `scope: "mine"`, `limit: 200`). If the result gives a `next_page_token`, list again with the same scope and limit and that value as `page_token`, and keep going until no `next_page_token` is given. Note every artifact titled exactly "CareerOS".
2. **Confirm each one.** Leave out the artifact whose URL is the Release URL above. Read each of the others (Artifact tool, `action: "read"`, with its URL). The page is small. Keep only those whose page contains `<meta name="careeros-version"`. If one or more remain, CareerOS is already there: follow "Updating CareerOS" instead.
3. **If none remain, publish a new copy.** Read `${CLAUDE_PLUGIN_ROOT}/app/careeros.html` in full. Then publish it with the Artifact tool:
   - `file_path`: `${CLAUDE_PLUGIN_ROOT}/app/careeros.html`
   - `icon`: `briefcase`
   - `description`: `Your job search in one private place.`
   - `capabilities`: exactly the object in the capabilities block above
   - `files`: the files map above, with `RELEASE_URL` filled in
   - no `url`
   Then follow "Checking the app files", then "After publishing".
4. **If the publish is refused because the release artifact cannot be opened** (the person's account cannot open `RELEASE_URL`), stop. Tell the person plainly: "CareerOS's release page can't be reached from your account, so I couldn't set CareerOS up. Please tell the makers at https://github.com/kmanicka/CareerOS/issues." Do not try any other way of hosting or fetching the app files.
5. If the publish fails for any other reason, give the exact error text and stop.

## Updating CareerOS

1. List the person's own artifacts (Artifact tool, `action: "list"`, `scope: "mine"`, `limit: 200`). If the result gives a `next_page_token`, list again with that value as `page_token`, until no `next_page_token` is given. Note every artifact titled exactly "CareerOS".
2. Leave out the artifact whose URL is the Release URL above. Read each of the others (Artifact tool, `action: "read"`, with its URL) and keep only those whose page contains `<meta name="careeros-version"`. If none remain, there is nothing to update: follow "Opening CareerOS for the first time" from its step 3.
3. If several remain, use the most recently updated one, and tell the person the others exist (do not change or delete them).
4. Read `${CLAUDE_PLUGIN_ROOT}/app/careeros.html` in full.
5. Publish it to that copy's URL with the Artifact tool:
   - `file_path`: `${CLAUDE_PLUGIN_ROOT}/app/careeros.html`
   - `url`: the copy's URL
   - `files`: the files map above, with `RELEASE_URL` filled in
   - `capabilities`: pass the block above only if the stored declaration shown by your read of the copy differs from it. If the read does not show the stored declaration, pass the block. If it shows the same declaration, leave `capabilities` out.
   - Leave out `icon` and `description`, so they stay as they are.
6. If the publish is refused because the release artifact cannot be opened (the person's account cannot open `RELEASE_URL`), stop. Tell the person plainly: "CareerOS's release page can't be reached from your account, so I couldn't update CareerOS. Please tell the makers at https://github.com/kmanicka/CareerOS/issues." Do not try any other way of hosting or fetching the app files. If it fails for any other reason, give the exact error text and stop.
7. Follow "Checking the app files", then "After publishing", and also say: "Your data is still there."

## "Is CareerOS up to date?"

1. Read `${CLAUDE_PLUGIN_ROOT}/app/careeros.html` and take the `content` of its `<meta name="careeros-version" ...>` tag. That is the newest version this plugin has.
2. List the person's own artifacts (Artifact tool, `action: "list"`, `scope: "mine"`, `limit: 200`, following `next_page_token` with `page_token` until there are no more pages) and read each one titled exactly "CareerOS" (Artifact tool, `action: "read"`), leaving out the artifact whose URL is the Release URL above. If there is none, say CareerOS is not set up yet and offer to open it. If there are several CareerOS pages with the tag, use the most recently updated one.
3. Take the `content` of the `careeros-version` tag from that read. If the published page has no `careeros-version` tag, say it is not a CareerOS page, and stop.
4. If the two versions match, say CareerOS is up to date. If the plugin's version is newer, offer to update, and update only when the person says yes.
5. Also tell the person that the running app shows its own version under App in CareerOS's Settings screen. That is the version of the app files, which can be newer than the page.

## Checking the app files

After every publish, first time and update alike, check that the app files were copied. List the artifact's files (Artifact tool, `action: "list"`, `scope: "files"`, `url`: the CareerOS artifact's URL) and look for both `app.js` and `app.css`. If either is missing, stop. Tell the person: "CareerOS was published, but its app files did not copy, so it will not open yet. Please tell the makers at https://github.com/kmanicka/CareerOS/issues." Do not try any other way of hosting or fetching the files.

## After publishing

Tell the person, in plain words:

- the link to CareerOS
- that it is private to them
- "Reading job links and LinkedIn works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window."
- "To give it its own window, open Settings in CareerOS and choose Install as an app."
- that what they put into CareerOS is stored in their own Claude account, in storage that belongs to the CareerOS page, and is not sent to the people who made it
- that to send feedback they can use the Feedback screen in CareerOS, or open an issue at https://github.com/kmanicka/CareerOS/issues

## Rules that always apply

- Never publish to the release artifact (the Release URL above), and never treat it as the person's CareerOS, even if it is in their list.
- If a list or read call fails, stop and report the error. Never publish a new copy unless the listing completed.
- Never publish the page as public and never change who it is shared with. It is private to the person.
- Never delete an artifact.
- Never read back, summarise or move what the person has stored in CareerOS unless they ask.
- Never rebuild, search for, download or host the app files another way. They come only from the release artifact, through the files map.
- If `${CLAUDE_PLUGIN_ROOT}/app/careeros.html` cannot be read, stop. Tell the person: "CareerOS did not install fully. Please remove the plugin and add it again."

## "Remove CareerOS"

Do not delete anything yourself. Explain that deleting the CareerOS page also deletes everything stored in it: their profile, saved jobs and applications. Tell them to:

1. Export a backup first, from Settings in CareerOS, if they want to keep their data.
2. In Settings, choose Delete everything. If it says not everything was deleted, press it again.
3. Then, if they like, remove the CareerOS page themselves from their artifacts list.

Offer to walk them through where that list is.
