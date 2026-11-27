---
name: careeros
description: Opens CareerOS, a private app for managing a job search: build your profile, judge which jobs fit, tailor a resume, track applications. Use when someone wants to open, install, set up or update CareerOS, or asks for help with a job search or resume after a layoff or career change.
---

# CareerOS

CareerOS is a private page that lives in the person's own Claude account. Your job is to put it there, keep it up to date, and give them the link. The person may not be technical: use plain words and no jargon.

The page is one file, bundled with this plugin at `${CLAUDE_PLUGIN_ROOT}/app/careeros.html`. It is very large (about 3 MB). Never open it, read it, print it or paste it into the conversation. Only pass its path to the Artifact tool.

If that path cannot be read, stop. Tell the person: "CareerOS did not install fully. Please remove the plugin and add it again." Do not rebuild the file and do not search for another copy.

## Rules that always apply

- Never read, summarise or move the person's career data in chat unless they ask.
- Do not open the published page to look inside it, and do not read back or summarise anything the person has stored in CareerOS.
- Do not publish the page as public and do not change who it is shared with. It is private to the person.
- Never delete an artifact.

## Capabilities

Publish with exactly these capabilities. They are the same ones the app declares.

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

## Opening CareerOS (install or update)

1. Look for an existing copy. List the person's own artifacts (Artifact tool, `list`, scope `mine`) and look for one titled exactly "CareerOS" that came from this plugin. If there are several, use the most recently updated one, and tell the person the others exist.

2. If there is no copy, publish a new one with the Artifact tool:
   - file path: `${CLAUDE_PLUGIN_ROOT}/app/careeros.html`
   - icon: `briefcase`
   - description: `Your job search in one private place.`
   - capabilities: exactly the object in the block above
   Do not pass a `url`. Then go to step 4.

3. If a copy exists, read it first (Artifact tool, `read`, with its URL; the tool requires this). The result may be very long: do not repeat or summarise it, and look only at the stored capabilities and URL. Then publish the bundled file to that same URL, so the link stays the same and the person's data is kept. Pass `capabilities` only if the declaration stored on the existing copy differs from the block above; otherwise leave it out so the stored one carries forward. Do not change the icon or description.

4. Tell the person, in plain words:
   - the link to CareerOS
   - that it is private to them
   - "Open it in the Claude desktop app to read job links and import LinkedIn."
   - "To give it its own window, open Settings in CareerOS and choose Install as an app."
   - that their data stays in their Claude account
   - that to send feedback they can use the Feedback screen in CareerOS

   If this was an update, also say: "Your data is still there."

5. If publishing fails, give the exact error text and stop. Do not try other ways to host the page.

## "Is CareerOS up to date?"

The published page carries its version in a tag near the top: `<meta name="careeros-version" content="...">`. The bundled file has the same tag. Compare only that version number. For the bundled file, run `head -c 300` on it with the shell tool to see the tag (never print the whole file). For the published copy, read it with the Artifact tool; that may return the whole page, so do not repeat or quote any of it back, and take only the version number from it. If they match, say CareerOS is up to date. If the bundled one is newer, offer to update, and do it only when the person says yes, following "Opening CareerOS" step 3.

## "Remove CareerOS"

Do not delete anything yourself. Explain that deleting the CareerOS page also deletes everything stored in it: their profile, saved jobs and applications. Tell them to export a backup first (Settings in CareerOS), and then to delete the page themselves from their artifacts list. Offer to walk them through where that list is.
