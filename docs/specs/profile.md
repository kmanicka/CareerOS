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

## The page (#166)
- Profile is a page in the 2.0 card language, one column at every width. Its header says "Profile" and "<n> facts · <n> confirmed · <n> unconfirmed. Coaches can only say what these show." (rejected facts are not counted); with no facts, "Your facts and your answers. Coaches can only say what these show."
- In order: the **filter**, one card per group of facts, **Sources** (each file, link, LinkedIn import and paste the facts came from, with its kind and "<n> facts · <n> to confirm" or "· all confirmed", and "Confirm <n> from this source"; then adding a resume, a paste or a link, the read's summary and "Add by hand"), **Your answers · deal-breakers**, and the LinkedIn edits. Contacts are in the Network tab since 2.5 (#524, networking.md). With no facts yet, Sources comes first, followed by "Nothing here yet". Job postings are not listed as sources. A "Typed by you" source shows only while a fact rests on it. Sources has no Remove yet: removing one would delete its facts, and is left for its own issue.
- The filter is a row of pressed buttons, "Show facts": All, "Unconfirmed (<n>)", Confirmed and, when any are rejected, "Rejected (<n>)". It is for this visit only. Under Unconfirmed, a fact confirmed there stays in view, marked Confirmed, until the filter changes, so Undo and focus keep their place; a role shows with its unconfirmed achievements even when the role itself is confirmed. With nothing to show, Unconfirmed says "Nothing waiting · Every fact here is confirmed." and Confirmed says "Nothing confirmed yet".
- Each fact row carries its state as a word: "Unconfirmed" in a dashed outline, or "Confirmed" with a check (the same `FactStatus` as the conversation's Facts found card). Edit on Profile opens the record editor in place; a fact chip in a conversation opens the same fact in the side panel.
- Phone width: nothing scrolls sideways, row actions drop under their text, and every button and the filter are 44px tall.

## Your answers · deal-breakers (#166)
- The four deal-breakers a job is checked against, carried over to every job: **Work authorisation** and **Location and office days** (each answer the person gave, with the job's words and "You said: <answer>", or "Not answered yet. The first job that asks will ask you."), **Lowest pay you'd take** (the lowest figure in what they said they won't accept, "<figure>, from what you said you won't accept", or "Not given yet."), and **Years of experience** ("<n> years, counted from the dates of your roles", with how many roles have no dates; counted by code, never asked, and read-only). Any other must-have the person answered is listed under "Other must-haves".
- "Change your answer" on an answer offers Yes, No (and With sponsorship, for work authorisation only), Forget and Cancel. A changed or forgotten answer is applied to every job's latest read, as on the job screen. On the lowest pay it opens "What you won't accept (pay, location, hours)" with the person's own words; saving keeps what they want and settles each job's verdict again.

## Reading the screen
- Given records, then they are grouped as Person, Experience (newest position first, each with its achievements beneath), Education, Credentials, Skills and Links; rejected records are not shown under All, Unconfirmed or Confirmed.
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
- A credential's form has Name, Type (Licence, Certification, Clearance or Degree recognition; optional), Issuer, "Where it holds (state, province or country)", Status (Active, In progress, Lapsed or Expired; a clearance adds "Eligible, not read in", a degree recognition "Applied" and "Assessed as equivalent", #442) and Issued. Type, status and region are set only by the person, never read from a source: a resume or link read never gives them (#413). Only Active is ever held. On a resume's Certifications section, a held credential (or one with no status) prints as it is, one assessed as equivalent adds "(assessed as equivalent)", and the rest are left off (#412). Its row shows the type beside the issuer and region, and its status, or "Status not set" (#297). Code reads the status in the fit read (fit.md) and the honesty checks (honesty.md): "In progress" is never shown as held.
- A credential can also be added in a conversation, with the Credential card's "Add a credential" form (chat.md). It saves through the profile store like "Add by hand", confirmed, but its quote is the name alone, in the person's exact words.
- Given a date typed in a form that is not YYYY, YYYY-MM or "present", then Save is off and the hint says why.
- A role's organisation, a school, a credential or a skill can have other spellings (PRD 6.5): "Other spellings" on its row opens the list, with Add ("Another spelling") and Remove for each. A spelling is refused when it is the name itself ("That is already how this name is written."), already in the list ("That spelling is already in the list.") or the eleventh ("Up to 10 spellings can be kept."). Both comparisons ignore case and accents, as the name check does, so "Nestle" is the name "Nestlé" (#298). The same rules hold in the conversation's Other spellings card (chat.md), which saves through this store. A saved spelling counts as the name in the name check (honesty.md) and when a contact's company is matched to a job's (chat.md), never as evidence for a figure.
- **Career breaks** (PRD 6.5): dates and a fixed label ("Personal reasons" by default) and an optional private note, with Add, Edit and Remove with Undo. Their dates are checked by `checkBreak` in `domain/breaks.ts` (a start as YYYY or YYYY-MM; an end empty, "present", or such a date not before the start), which the conversation's Career break card uses too (chat.md, #300). A break can be added there as well; Profile keeps its own form. Nothing under `ai/` or `export/`, and not `features/chat/drafts.ts`, reads career breaks, so the note never reaches a resume, a draft or Claude (guarded by `profile.breaks.test.tsx`).

## Claude unavailable
- Given Claude cannot read the resume (unavailable, declined, busy or failed), when it is added, then the source stays saved, the matching message from `aiMessage` is shown, and the "Add by hand" form is open.
- The paste box hint says "Or paste its text here. You'll check each fact it finds; the ones you haven't confirmed are marked wherever they're used." The empty profile says "Facts you haven't confirmed are marked wherever they're used." Facts that aren't confirmed yet are used in fit reads, resumes and LinkedIn edits, and each use marks them (see fit.md, resume.md), so the copy never says they are unused.
- Opening a record's editor, or "Add by hand", moves focus into the form; closing it returns focus to the button that opened it.
- After a record's "Confirm", focus goes to its "Edit" button. After "Reject", to the next record in the section, else the one before, else the section heading. After "Confirm all", to the section heading.
- Reading a resume, a pasted page or a link says "Claude is reading. This can take a minute." (for LinkedIn, "Reading your LinkedIn profile…") to a screen reader when it starts, and once when it ends: what the read found, as shown on the screen, or "That didn't finish. The message on the screen says why." LinkedIn's section-by-section progress is only shown.

## What a read left out (#52)
- A fact the checks leave out is counted in the read's summary as before, and listed: "Show what was left out" opens the list, each fact in a few words (its title and employer, name, school, label or text) with "Add by hand", which opens the form on an achievement in those words.
- A date the read's check or the draft gate removes (its year isn't in the quote, "present" isn't next to a start date, or it isn't on its title's line) counts as a detail left out, like an email or degree.
- Profile opened at `#/profile?add=<words>` opens "Add by hand" on an achievement in those words; at `#/profile?hand` (from a flag's "Add a career-break record") it opens "Add by hand" empty.

## Undo and the Rejected list (#53)
- After "Confirm", "Confirm all", "Confirm <n> from this source" or "Reject", a message says what was done ("Confirmed 4 facts", "Rejected SQL") with "Undo", which puts each record back to the review it had, and focus goes to the record put back (the first one, after a "Confirm all"). The message stays ten seconds, and waits while the pointer or keyboard focus is on it.
- Rejected records are listed under the filter's "Rejected (<n>)", each with "Bring back", which makes it unreviewed again and shows All, with focus on the record back in its section. Rejected records are used nowhere until brought back.

## Your words (#54)
- A confirmed achievement or position offers "Describe in your own words". It shows the fact as it stands and a box "In your own words"; a position also has "Your title in plain words". Opened from a fit read (`#/profile?bridge=<record id>&for=<requirement>`), it opens at once and says "Written for: <requirement>".
- Saving checks the words against the fact and its position (and, for a position, its own achievements): ordinary words and the job's vocabulary are free, but every figure, spelled-out number, name and role or seniority word must already be there (see honesty.md). If not, it says why and saves nothing.
- "Your words" are saved as a new confirmed achievement linked to the fact (`bridgeOf`) under the same position, tagged "Your words" and "Describes: <fact>". The fact itself is kept as it is. A plain-words title is kept on the position and shown as "In plain words: …"; it never replaces the real title.
