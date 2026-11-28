# Profile from a resume

Plain-words behaviour for the cases the tests cover. Claude only proposes; code drops anything whose words are not in the source; the person decides.

## Adding a source
- Given a resume file that can be read, when it is added, then the source is saved as a resume with the file's name, Claude is asked to read it, and the records that come back are listed as unreviewed.
- Given pasted text of 200 to 200,000 characters, when it is read, then it is saved as a source named "Pasted resume" and read the same way as a file.
- Given pasted text shorter than 200 characters, when it is read, then nothing is saved and the screen says "We couldn't read text from this file".
- Given pasted text longer than 200,000 characters, when it is read, then nothing is saved and the screen says "That's too long to read in one go. Paste a shorter section."
- Given a file that has no readable text, when it is added, then the screen says "We couldn't read text from this file" and the paste box is there to use instead.

## What is kept
- Given Claude proposes a record whose quote is not in the source text, when the answer is applied, then that record is not saved and is counted as dropped.
- Given every record is sourced, when applied, then each saved record has a new id, the source id, its quote and review "unreviewed".
- Given an achievement points at a position by its place in the answer, when applied, then it is saved with that position's id; if the position was dropped, the achievement is saved without one.
- Given a person record already exists and is not rejected, when a new answer has another person record, then it is not added.
- Given an existing record that was rejected, when the answer has a record of the same kind with the same key words (ignoring case and spaces at the ends), then it is not added again and is counted as skipped.
- Given an existing record that is not rejected, when the answer has one with the same key words, then it is not added again, so adding the same resume twice does not double the profile.
- Given a date that is not YYYY or YYYY-MM, or whose year is not in the record's quote, when applied, then the date is left out, never guessed.
- Given Claude says a number belongs to an achievement but the number is not in its quote, when applied, then that number is left out.

## Reading the screen
- Given records, then they are grouped as Person, Experience (newest position first, each with its achievements beneath), Education, Credentials, Skills and Links; rejected records are not shown.
- Given a record, when its row is opened and "Where this came from" is pressed, then the source name and the quoted words are shown.
- Given an unreviewed record, then its row carries the margin mark and, when opened, a "Confirm" action; confirming it saves it as confirmed and removes the mark.
- Given an unreviewed record, then its source words show under its row without opening it: "The source says (From <source>)" and the quote. Once it is confirmed, they show on demand through "Where this came from".
- Given a record Claude reworded (its text is not its quote word for word, see honesty.md), then it is tagged "Reworded by Claude" and its row lists "Words not in the source: …".
- Given a section with unreviewed records, then below its records it offers "Confirm all <n>", counting only the records in their source's own words; pressing it confirms exactly those. Reworded records are left out and the section says "<n> reworded by Claude: compare … and confirm … one by one."
- Given a source with unreviewed records, then below all the sections the screen offers "Confirm <n> from this source", with the same count and the same rule.
- Given a record, when "Reject" is pressed, then it disappears and re-adding the same resume does not bring it back.

## Editing by hand
- Given a record, when it is edited and saved, then it is confirmed, its quote is the typed text, and its source is a "Typed by you" source that contains that text.
- Given "Add by hand", when a kind and its required fields are filled and saved, then the record is saved as confirmed, sourced to the typed source.
- Given a date typed in a form that is not YYYY, YYYY-MM or "present", then Save is off and the hint says why.

## Claude unavailable
- Given Claude cannot read the resume (unavailable, declined, busy or failed), when it is added, then the source stays saved, the matching message from `aiMessage` is shown, and the "Add by hand" form is open.
- The paste box hint says "Or paste its text here. You'll check each fact it finds; the ones you haven't confirmed are marked wherever they're used." The empty profile says "Facts you haven't confirmed are marked wherever they're used." Facts that aren't confirmed yet are used in fit reads, resumes and LinkedIn edits, and each use marks them (see fit.md, resume.md), so the copy never says they are unused.
- Opening a record's editor, or "Add by hand", moves focus into the form; closing it returns focus to the button that opened it.

## What a read left out (#52)
- A fact the checks leave out is counted in the read's summary as before, and listed: "Show what was left out" opens the list, each fact in a few words (its title and employer, name, school, label or text) with "Add by hand", which opens the form on an achievement in those words.
- A date the draft gate removes (its year isn't in the quote, "present" isn't next to a start date, or it isn't on its title's line) counts as a detail left out, like an email or degree.
- Profile opened at `#/profile?add=<words>` opens "Add by hand" on an achievement in those words.

## Undo and the Rejected list (#53)
- After "Confirm", "Confirm all", "Confirm <n> from this source" or "Reject", a message says what was done ("Confirmed 4 facts", "Rejected SQL") with "Undo", which puts each record back to the review it had. The message stays ten seconds, and waits while the pointer or keyboard focus is on it.
- Rejected records are listed under "Rejected (<n>)", closed until opened, each with "Bring back", which makes it unreviewed again. Rejected records are used nowhere until brought back.

## Your words (#54)
- A confirmed achievement or position offers "Describe in your own words". It shows the fact as it stands and a box "In your own words"; a position also has "Your title in plain words". Opened from a fit read (`#/profile?bridge=<record id>&for=<requirement>`), it opens at once and says "Written for: <requirement>".
- Saving checks the words against the fact and its position (and, for a position, its own achievements): ordinary words and the job's vocabulary are free, but every figure, spelled-out number, name and role or seniority word must already be there (see honesty.md). If not, it says why and saves nothing.
- "Your words" are saved as a new confirmed achievement linked to the fact (`bridgeOf`) under the same position, tagged "Your words" and "Describes: <fact>". The fact itself is kept as it is. A plain-words title is kept on the position and shown as "In plain words: …"; it never replaces the real title.
