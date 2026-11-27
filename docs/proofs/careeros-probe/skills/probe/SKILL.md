---
name: probe
description: Publishes the CareerOS runtime probe page as an artifact and gives the person its link. Use only when the user asks to run the CareerOS probe.
---

# CareerOS runtime probe

Publish the test page and hand over the link. Do nothing else: do not edit the page, do not press its buttons, do not summarise results.

1. Call the Artifact tool to publish the file `${CLAUDE_PLUGIN_ROOT}/probe.html` (publish action, no `url`), with this `capabilities` value, exactly as written:

   ```json
   {"sample":{},"db":{},"user":{},"desktop":{},"downloads":true,"mcp":{"servers":[{"server":"host:claude_browser","tools":["navigate","get_page_text","read_page"]}]}}
   ```

   Pass `icon` as `test`. If the path above was not filled in, search for a file named `probe.html` inside a folder named `careeros-probe` and publish that one.

2. Give the person the link and tell them: "Open the link, press each button from top to bottom, allow anything Claude asks about, then press Copy results and paste the text back to me. For the browser test, use the Claude desktop app."

3. If publishing fails, report the exact error text and stop.
