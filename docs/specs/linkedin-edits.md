# LinkedIn edits as a copy-ready list

Plain-words behaviour for the cases the tests cover. Claude only proposes new text for the person's LinkedIn headline, About and position descriptions, aimed at the jobs they are going for. Code decides what stays, with the same honesty checks that guard resume lines. The app never writes to LinkedIn in this release: the person copies the text and pastes it themselves.

## Where it is
- A "LinkedIn" section on the Profile screen, under its own heading. Nothing on this screen navigates to LinkedIn, clicks on it, types into it or writes to it. Reading the profile (the import) is unchanged and stays read-only.

## The current LinkedIn text
- When a LinkedIn import finishes, the app saves a snapshot of the profile as it was read: headline, About, and each position's description (with the position record it matches, found by organisation and title, ignoring case and spaces), the time it was taken and the source it came from. Importing again replaces it.
- With no snapshot the panel says "Import your LinkedIn profile first, or paste your current headline and About here." and shows two text boxes (headline, About) and "Save". A pasted snapshot has no position descriptions.
- Wiping the app's data removes the snapshot and the written edits. Removing the LinkedIn source the snapshot came from removes both too; removing any other source leaves them. A backup carries the snapshot and the edits and restores them.

## What Claude is given
- The profile records that are not rejected, one per line as `[id] kind: summary`, between fences as data. Rejected records are never sent.
- The current headline, About and the description of each position that matches a position record, between fences as data.
- The jobs the person is going for: every tier 1 job; when none is tier 1, every job. Each with its role, company and requirements. With no jobs at all the panel says "Add a job you're aiming for first." and makes no call to Claude.
- Rules: write only from the records; keep the person's own wording and numbers; never add a fact, number, tool, scope, employer or ownership the records do not show; use the jobs' terms only where a record supports them; no stock adjectives; headline at most 220 characters, About at most 2,600, a position description at most 2,000; change only the fields that need it.

## The answer is checked
An edit is `field` (`headline`, `about` or `position:<position record id>`), the proposed text and the record ids it rests on. An edit is dropped, and counted, when:
- its field is not one of those, or is a position that the snapshot does not match to a position record, or it repeats a field already kept (the first is kept);
- the text is empty, the headline is over 220 characters, the About over 2,600, or a position description over 2,000;
- a sentence of it fails the honesty line check against the records it rests on (plus, for a position, that position record, the person's skills and the person's name): nothing to rest on, a record that is unknown or rejected, a figure or spelled-out number that is in none of those records, or a name, tool, place or acronym that is in none of them, or a title or seniority word (director, founder, chief, president, head of, manager and the rest of the role words in the honesty spec) that none of the records it rests on, nor its position, has. Text is split on `.`, `!`, `?` (when followed by a space or the end), new lines and bullet marks, and every sentence is checked. A headline is kept or dropped whole. In About or a position's description only the sentences that fail are left out and the rest kept, lines and their order unchanged; the edit is counted once as cut. When every sentence fails, the edit is dropped;
- a headline is checked segment by segment, split on `|`, `·`, `•`, `—`, `–`, ` - ` and commas. A segment is not a sentence, so every capitalised word in it must be in the records, skills or name, even the first;
- a position edit rests on something that is not that position or one of its achievements;
- it uses a word from the jobs' requirements (the same rule as for Claude's resume lines) that none of the records it rests on, nor its position, contains;
- it uses a stock adjective (the resume's list: results-driven, passionate, and so on);
- it is the same as the current text, ignoring spaces at the ends and runs of spaces.
Claude can take a minute, so after it answers the snapshot, the jobs and the records are read again. The same check runs against what is stored now. If the snapshot changed meanwhile, nothing is saved.

## The list
- Edits are saved with the time written and the time of the snapshot they were written for, so they are still there after a reload. "Write again" replaces them.
- When the snapshot is not the one the edits were written for, the panel says "Your LinkedIn text has changed since these were written." and offers "Write again".
- Each row shows the field in plain words ("Headline", "About", "<title> at <organisation>"), a redline of the current text against the proposed text, a "What this rests on" disclosure listing the records with their review state and "Confirm" for those not yet confirmed, a "Confirm before using" mark when any record it rests on is not confirmed, and a "Copy" button.
- "Copy" puts the proposed text on the clipboard and the button reads "Copied" for a moment. If the clipboard refuses, the row says "Copy didn't work. Select the text and copy it yourself." and shows the proposed text in a read-only box.
- When edits were dropped the panel says how many Claude suggested that the profile does not support.
- Under the list: "Applying these to LinkedIn for you is coming in an update."
- A failed save shows the shared "That didn't save" banner. The busy state always clears.
