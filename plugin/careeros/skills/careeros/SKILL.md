---
name: careeros
description: Opens CareerOS, a private app for managing a job search: build your profile, judge which jobs fit, tailor a resume, track applications. Use when someone wants to open, install, set up or update CareerOS, or asks for help with a job search or resume after a layoff or career change.
---

# CareerOS

CareerOS is a private app for managing a job search: the person builds a profile, judges which jobs fit, tailors a resume and tracks applications, using only what is true about them. It runs as a private artifact (a page) in the person's own Claude account.

This skill opens CareerOS for the first time, updates it, checks whether it is up to date, and explains how to remove it. The person may not be technical: use plain words and no jargon.

## Fixed inputs

- **Page file:** `${CLAUDE_PLUGIN_ROOT}/app/careeros.html`. It is a small page (under 4 KB) that starts the app. Read it in full before publishing it: the Artifact tool requires that, and here it is quick.
- **Release artifact:** the app itself (`app.js` and `app.css`) is published once by the makers of CareerOS in a release artifact that anyone with the link can open. Its URL is called `RELEASE_URL` below and is this one:

<!-- release:start -->
Release: https://claude.ai/artifact/REPLACE_WITH_RELEASE_ARTIFACT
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

- **Capabilities:** exactly this object. It is the same one the app declares.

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

A CareerOS page is titled exactly "CareerOS" and its page contains `<meta name="careeros-version"`. A page titled CareerOS without that tag is not ours: never publish over it, and do not treat it as CareerOS.

## Opening CareerOS for the first time

1. **Look for an existing copy.** List the person's own artifacts (Artifact tool, `action: "list"`, `scope: "mine"`, `limit: 200`). If the result gives a `next_page_token`, list again with it, and keep going until there are no more pages. Note every artifact titled exactly "CareerOS".
2. **Confirm each one.** Read each of those (Artifact tool, `action: "read"`, with its URL). The page is small. Keep only those whose page contains `<meta name="careeros-version"`. If one or more remain, CareerOS is already there: follow "Updating CareerOS" instead.
3. **If none remain, publish a new copy.** Read `${CLAUDE_PLUGIN_ROOT}/app/careeros.html` in full. Then publish it with the Artifact tool:
   - `file_path`: `${CLAUDE_PLUGIN_ROOT}/app/careeros.html`
   - `icon`: `briefcase`
   - `description`: `Your job search in one private place.`
   - `capabilities`: exactly the object in the capabilities block above
   - `files`: the files map above, with `RELEASE_URL` filled in
   - no `url`
   Then follow "After publishing".
4. **If the publish is refused because the release artifact cannot be opened** (the person's account cannot open `RELEASE_URL`), stop. Tell the person plainly: "CareerOS's release page can't be reached from your account, so I couldn't set CareerOS up. Please tell the makers at https://github.com/kmanicka/CareerOS/issues." Do not try any other way of hosting or fetching the app files.
5. If the publish fails for any other reason, give the exact error text and stop.

## Updating CareerOS

1. Find the confirmed CareerOS copies as in steps 1 and 2 above. If there are several, use the most recently updated one, and tell the person the others exist (do not change or delete them).
2. Read `${CLAUDE_PLUGIN_ROOT}/app/careeros.html` in full.
3. Publish it to that copy's URL with the Artifact tool:
   - `file_path`: `${CLAUDE_PLUGIN_ROOT}/app/careeros.html`
   - `url`: the copy's URL
   - `files`: the files map above, with `RELEASE_URL` filled in
   - `capabilities`: pass the block above only if the stored declaration shown by your read of the copy differs from it. If the read does not show the stored declaration, pass the block. If it shows the same declaration, leave `capabilities` out.
   - Leave out `icon` and `description`, so they stay as they are.
4. If the publish is refused because the release artifact cannot be opened, tell the person as in step 4 of the first-time open, and stop.
5. Follow "After publishing", and also say: "Your data is still there."

## "Is CareerOS up to date?"

1. Read `${CLAUDE_PLUGIN_ROOT}/app/careeros.html` and take the `content` of its `<meta name="careeros-version" ...>` tag. That is the newest version this plugin has.
2. Find and read the person's CareerOS copy as in "Opening CareerOS for the first time", steps 1 and 2, and take the same tag's `content` from the read. If there is no copy, say CareerOS is not set up yet and offer to open it.
3. If the published page has no `careeros-version` tag, say it is not a CareerOS page, and stop.
4. If the two versions match, say CareerOS is up to date. If the plugin's version is newer, offer to update, and update only when the person says yes.

## After publishing

Tell the person, in plain words:

- the link to CareerOS
- that it is private to them
- "Open it in the Claude desktop app to read job links and import LinkedIn."
- "To give it its own window, open Settings in CareerOS and choose Install as an app."
- that what they put into CareerOS is stored in their own Claude account, in storage that belongs to the CareerOS page, and is not sent to the people who made it
- that to send feedback they can use the Feedback screen in CareerOS, or open an issue at https://github.com/kmanicka/CareerOS/issues

## Rules that always apply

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
