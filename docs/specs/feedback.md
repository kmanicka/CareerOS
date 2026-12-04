# Feedback

CareerOS has no server and sends nothing. This section of Settings (a page of its own before 2.5, D9) is the one way the maker hears from the people using it: the person writes a note, sees exactly what will be sent, and their browser opens a pre-filled new-issue page on the public GitHub repository.

## The section
- The Feedback section of Settings, between App and Diagnostics; `#/feedback` opens Settings with focus on its heading. The form (`FeedbackForm`) takes the runtime only: it is given no repository and no feature store, so it cannot read the profile, targets or resumes.
- A group "What kind of note is this?" with "An idea", "Something went wrong" (the default) and "Something worked well", each a 44px row.
- One text box labelled "Your note".
- Above the button: "This opens a public GitHub issue page with your note in its address, so GitHub receives the note when the page opens. Don't include anything private." and "You'll need a GitHub account. Nothing from your profile, jobs or resumes is included."
- A block "This is exactly what will be sent" (an h3) shows the issue title and body, read back out of the very address that will be opened, so the two cannot differ.
- "Open GitHub to send" is off while the note is empty or only spaces. Pressing it calls `openExternal` once with the address, then shows "GitHub opened in your browser. Press Submit there to post it." (in a status line that is always there, and cleared when the kind changes) The note stays in the box. "Write another" clears it.
- Under the warnings: "Reporting something that went wrong? Copy diagnostics, just below, and paste them into your note."
- Past 3,600 characters: "Long notes are cut at 4,000 characters."

## The address
- Exactly `https://github.com/kmanicka/CareerOS/issues/new` with `labels` (the kind), `title` and `body` (whose first line is "Kind: <the kind in words>", because GitHub ignores labels for most people), built with `URL` and `URLSearchParams`, whatever the text contains.
- Title: the first 60 characters, runs of whitespace made one space, trimmed; ends with "…" if the note was longer.
- Body: the note (cut at 4,000 characters) then `\n\n---\nCareerOS <version> · <where>`. `where` is `local` for the local runtime, otherwise `artifact`.
- The address stays under 8,000 characters after encoding; if it would not, the note is cut further, and the same "Long notes are cut" line shows.
- Nothing else goes in: no profile, target, resume or link text.

## Issue forms on GitHub
`.github/ISSUE_TEMPLATE/feedback.yml` and `bug.yml` are for people who open an issue on GitHub directly, each with a required description and a reminder not to paste private details. `config.yml` keeps blank issues on so the app's pre-filled link works.
