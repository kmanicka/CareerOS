# Tailored resume and export

Plain-words behaviour for the cases the tests cover. Claude only proposes lines. Code decides what stays: a line stays only if it rests on named, non-rejected profile records and every figure in it is in those records. Headings, titles, companies, dates and contact details come from the profile, never from Claude and never from typing.

## What Claude is given
- Every profile record that is not rejected, unreviewed ones included, one per line as `[id] kind: summary`, between fences as data (the same listing the fit read uses). Rejected records are never sent. A second fenced block says which achievement belongs to which position.
- The job (role, company, requirements with their tier) and the fit read (what each requirement rests on), between fences as data.
- Claude is told to write only from the records given; keep the person's own wording and numbers; use the posting's terms only where a record supports them; put the lines that answer the core requirements first; avoid summary adjectives ("results-driven", "passionate"); keep to two pages of lines; and to answer with lines for the sections summary, experience and skills only, each naming the record ids it rests on, an experience line also naming its position.

## The answer is checked
- Every line goes through the honesty line check. A line that rests on nothing, on an unknown record, on a rejected record, carries a figure or spelled-out number that is in none of the records it rests on, or names a person, company, tool, place or acronym that is in none of those records (nor its position, the person's skills or the person's name), is dropped.
- A line for a section other than summary, experience or skills is dropped: education and credentials lines are built by code from the records, one per record, never by Claude.
- An experience line must name a position, and the position must be a position record that is not rejected. Every record it rests on must be that position or an achievement that belongs to it, and at least one must be an achievement: a line resting on the position alone is dropped. A line resting on another position's achievement, or on an achievement with no position, is dropped.
- A skills line is one skill name. It must equal, ignoring case, the name of a skill record it rests on. It is shown with the record's own spelling. A skill listed twice is kept once.
- A line Claude writes is dropped when it uses a word from the job's requirements (five letters or more, compared by its first five letters, leaving out generic words such as product, manager, experience, customers, years, senior) that none of the records it rests on, nor its position, contains. The job's wording is not evidence. This applies to Claude's lines only; words the person types are judged by the name, term and number rules alone.
- A line longer than 300 characters is dropped. A line with any of these words (whole word, any case) is dropped: results-driven, passionate, synergy, seasoned, visionary, guru, ninja, rockstar, proven track record, detail-oriented, team player, hard-working, go-getter. A hyphen may also be a space.
- Every line the check drops is kept for the screen with why: a name, figure or job word (named) that isn't in the facts the line rests on, facts that don't belong in that part of the resume, a word that says nothing, too long, too many lines in that part, or a repeat. After a build the panel offers "Left out, and why (<n>)", which lists each line Claude suggested with its reason. For a missing name, figure or job word it offers "Add this to your profile", which opens Profile with "Add by hand" on an achievement in the line's words (the address `#/profile?add=<words>`), for the person to correct and save if it is true.
- At most 2 summary lines, 6 experience lines per position and 12 skills are kept, the first in Claude's order.
- The number of lines removed is reported ("dropped"). A line that rests on a record not yet confirmed carries the yellow mark in the margin (read out as "Rests on a fact you haven't confirmed."), and one count at the top says "N lines rest on facts you haven't confirmed".
- Claude can take a minute, so after it answers the records are read again and the same check runs against what is stored now. Nothing the person did meanwhile is overwritten: each build is saved as a new version.

## Building and versions
- A resume is built for one job, from the latest fit read, and only after a fit read exists. Without one the panel says "Read the fit first." With no usable records it says what the fit panel says.
- Each build saves a new version; earlier ones stay. The screen shows the latest. "Compare with the previous version" shows the full text of the previous version against the current one as a redline.
- When lines were dropped the screen says how many Claude suggested that the profile does not support.

## The page
- The header is the name from the profile's person record, then one line of location, email and phone from that record and the first two confirmed links (in the order they were saved), each only if present. Links that are not confirmed are never shown. When the person record is not confirmed, the header is marked "Confirm before sending" ("Your name and contact details aren't confirmed yet.") and counts as one item in the download count.
- Sections in this order, empty ones left out: Summary, Experience, Skills, Education, Credentials.
- Experience is grouped by position, current first, then by end date, newest first. Each heading is "title · organization · start – end" taken only from the position record, dates as "Jan 2025" or "2025", "Present" for a current role. A position with no lines still shows its heading. Every position that is not rejected shows. A heading built from a position that is not confirmed is marked "Confirm before sending" and counts in the download count.
- Education and credentials lines are not stored in the document. They are written from the current records each time the page is shown, compared or downloaded: degree, field, school and the year; name, issuer and the year. A record changed or added after the resume was built shows at once; a rejected or removed one disappears. They have no edit, move or remove here.
- Whenever the page is shown or downloaded every line is checked again against the records as they are now. A line that no longer passes (its record was rejected or removed, or its position no longer matches) is shown with the reason, marked as not in the download, and left out of the download.

## Editing
- The person can edit the text of a summary or experience line, remove a stored line, and move a stored line up or down within its section (or its position). Skills lines are names from the profile: they can be removed and moved, not retyped. Education and credentials lines come from the profile.
- An edit is checked when the person leaves the field. If it passes it is saved into the latest version in place and keeps what it rests on. If it fails it is not saved: the editor stays open and says why in words, and "Change it back" restores the last saved text.
  - A figure that is in none of the records: "This number isn't in your profile. Add the achievement first, or change the number."
  - A name, term or spelled-out number that is in none of the records: "<term>" isn't in your profile. Add it there first, or change the line. (the first offending term)
  - Rests on nothing or on a record that is gone: "This line no longer rests on anything in your profile."
  - Rests on a rejected record: "This line rests on something you rejected."
  - Empty: "A line can't be empty. Remove it instead."
- Clicking a line shows what it rests on: each record's name and its review state, with a "Confirm" action for one not yet confirmed. Confirming updates the line's mark and the count at once.
- Edit, Move up, Move down and Remove show when the pointer is over the line or focus is inside it, so the keyboard always reaches them (always shown on touch screens).

## Download
- "Download" opens a dialog. If any line is still marked, it says "N lines need confirming before you send this" ("1 line needs confirming before you send this"). The count is the marked lines, plus each marked position heading, plus one for a marked header. This is a count of lines, not a score.
- "Download Word" and "Download PDF" save `<Name>-<Company>-resume.docx` / `.pdf`. Every character outside letters, digits and hyphen in the name and company becomes a hyphen; runs of hyphens collapse; hyphens at either end go. An empty part is left out.
- If the save does not start the dialog says "The download didn't start. Try again."
- Word: Letter size, 0.75 inch margins, one column, real heading paragraphs, a real bullet list for experience lines, body in Georgia. No tables, text boxes, columns, images, headers or footers.
- PDF: the same structure as text (never an image), standard Times fonts, page breaks added as needed. Over two pages, the dialog says "This runs over two pages. Remove a few lines." and the download is still allowed.
- If a character cannot be written in the PDF's standard font, no PDF is made. When the character is in the name the screen says "PDF can't show some characters in your name. Download Word instead."; anywhere else it says "PDF can't show some characters in this resume. Download Word instead."
- Only the latest five versions for each job are kept; older ones are removed when a new one is saved.
- Both files carry exactly the checked lines and the headings from the profile, in the order shown.

- After "Remove" or "Move up" / "Move down" on a line, a message ("Line removed", "Line moved") offers "Undo", which puts the version's lines back as they were.
- A position's heading shows a plain-words title in brackets after the real title: "First Sergeant (operations and logistics lead for 140 staff) · US Army · …".
- A line resting on a fact in the person's own words is tagged "Your words", and the panel counts them before download ("2 lines rest on facts in your own words. Read them once more before you send.").
