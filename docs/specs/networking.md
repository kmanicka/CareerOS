# Networking: contacts

The people the person knows at a company, saved only from their own words (PRD 6.5, 9.3, 9.10, 10, 11.1, 11.5). The drafts written to them are in chat.md (Drafts and the way in).

## Contacts (PRD 6.5, 9.3, 11.1)

- A contact is proposed only from the person's own typed words, never from anything pasted, a file or a page. Code reads a few plain patterns (`features/chat/contacts.ts`): "<Name> put me in touch with / introduced me to / connected me with <Name>[, a <role>] at <Company>", "<Name> works at <Company>", "<Name> is a <role> at <Company>", "I know <Name> at/from <Company>". A name is one to three capitalised words, and an ordinary opener ("Someone", "She", "My") is never a name. No pattern, no card: a contact is never invented.
- The coach says "You mentioned <name> at <company>. Want to save them as a contact? I only save people you tell me about." with the **Contact card** ("Contact, from your words", "<Name> · <Company>", the role and "Introduced by <name>" when the words said so, the person's sentence in quotes, "CareerOS saves only contacts you add, and never sends them to Claude."): "Add contact", "Edit" (name, company, role, how you know them; Save adds it) and "Dismiss" ("Dismissed. Nothing was saved."). Once added, the card keeps only the contact's id and is drawn live from the contact, so removing the contact leaves no copy of them in the conversation (#428). A contact needs a name and a company. Someone already saved gets "<Name> at <Company> is already one of your contacts." and, in that company's job conversation, "Draft a referral ask".
- Once added, the card ("Contact") shows the saved contact live, with "Edit", "Remove" ("Removed <name> from your contacts." with "Undo" while the conversation is open) and, in the conversation of a job at that company, "Draft a referral ask to <first name>". Adding it there brings the referral ask at once: "<Name> is saved as a contact." and "Here is a referral ask <first name> can act on in a minute."
- The Network tab lists them, with a page for each (see The Network tab, below). Profile no longer does (#524).

## What a coach sees (D4, decision C)

- How the person knows a contact is picked from a fixed list (`HOW_KNOWN` in `domain/contacts.ts`). "Search firm or recruiter" marks a search firm or a recruiter (#475), and so does a role with "recruiter", "headhunter" or "search partner" in it (`isSearchContact`). No new field: `how` and `role` are the contact's own. The private note is never sent to Claude and never put in a draft.
- A coach is given only a contact's id and the saved jobs at the same company (#451): `coachSees(contact)`, and `listContacts(contacts)` for all of them (PRD 10). Code puts the name into a finished draft. A test holds that nothing under `src/ai` reads contacts.
- A contact's company matches a job's ignoring case, accents, punctuation and "Inc" and the like, or through a spelling the person saved (`sameCompany` with `spellingsOf(records)`; see chat.md, Other spellings).

## Draft a note (PRD 6.5, #307)

- Each contact's page has "Draft a note". With a saved job at the same company, it opens that job's conversation, `#/c/new?job=<targetId>&then=referral`, which drafts the referral ask there as "Draft a referral ask" does. Its name says who and which job: "Draft a note to <name> about the <role> role at <company>".
- With several jobs at that company, it picks the most recent one still to apply for, else the most recent one (`jobForContact` in `domain/contacts.ts`).
- With none, the button is off, and the page says "Add a job at <company> to draft a note to <first name>." The note about the search for such a contact is drafted from the outreach plan (see The outreach plan, #475).
- The referral ask goes to the first saved contact at the company, as in the job conversation (see Known limits).

## The Network tab (PRD v2.5 7.1, 7.4, #524)

Design: `docs/design/2.5/network.html`. Code: `features/network/`.

- **The page** (`#/network`): "Network", "The people you know, and one next step with each. CareerOS keeps only the people you add.", and **Add a contact**. With no one yet there are no views: "No one here yet", why to start ("Most jobs are found through someone…"), Add a contact, and "Or tell the Networking coach about someone, in your own words…", a link to a new conversation with the Networking coach. Import from LinkedIn comes with #528.
- **The views**, a `Segmented` group "Show": Due this week (the default), Warm, By company and All. The one picked is kept while the app is open, so Back from a contact's page shows it again. Events joins them as a fifth view (#527). Each name is a link to the contact's page. On a phone (the narrow layout), each list of contacts is a list of links (name, then company and role or the next step, then warmth), never a table that scrolls sideways; at other widths it is a real table (the Jobs table's classes, without its minimum width) whose row header is the name, with a caption for screen readers.
  - **Due this week**: "Next steps you set", the contacts whose next step has a day on or before Sunday, late ones too, soonest first: Contact (with "<role> at <company>"), Next step, By ("Today" or "Sat, Dec 5"). None: "No next steps due by Sunday. Set one with Edit on a contact's page." The Networking coach's This week list leads this view (#526), and Log it on each row comes with the log (#525).
  - **Warm**: close and know-well contacts, the longest since last contact first (no last contact, first of all): "<n> people you're close to or know well, longest since you were in touch first." Name, Relationship, Warmth (a word in a tag, never a colour scale), Last contact ("Oct 2", with the year when not this year), Next step ("<step>, by Dec 5"). None: "No one is marked close or know well yet…".
  - **By company**: one card per company the person knows someone at (companies match as `sameCompany` says, with the person's other spellings), companies with saved jobs first, then by name. People (name, role · relationship, warmth) on the left, Saved jobs at that company on the right (the role, a link to the job, its verdict as on Jobs and its stage), or "No saved jobs at <company>." Then "Saved jobs where you don't know anyone yet": the open saved jobs (not accepted, declined, rejected, withdrawn or skipped) at companies with no contact, and "Ask the people you know who has worked there, or ask for an informational interview."
  - **All**: "Search contacts" matches name, company, role and tags on this device, ignoring case and accents; "Sort by" Last contact (newest first, the default), Name, Company or Next step date (soonest first); contacts without the date sort last. The count says "<n> contacts", or "<shown> of <n> contacts match “<words>”." Columns: Name, Company and role, Relationship, Warmth, Last contact, Tags.
- **A contact's page** (`#/network/<id>`): "Network" back, the name as its heading, "<role> at <company>". Draft a note (above), Edit, and a menu "More for <name>" with **Remove from contacts**. Log an interaction and the interactions log come with #525. "About <first name>": How you know them, Relationship, Warmth, Last contact ("Friday, October 2"), Next step ("<step>, by Saturday, December 5"), Tags, each "Not set" until set; then the private note when there is one, marked with a lock, "Private note" and "Never sent to Claude, and never put in a draft." "Saved jobs at <company>": the saved jobs at their company and any other linked to them, each with its verdict and stage, or "No saved jobs at <company>." Last, "Claude sees <first name> only as a contact number and a company. Never their name, role, tags or note." (what `coachSees` gives today; #526 changes it). An id that isn't a contact shows "Contact not found".
- **Add a contact and Edit** open the same drawer, with focus in Name: "Add only what they'd expect you to keep. Claude never sees their name, role, tags or note.", then Name, Company, Role, How you know them (`HOW_KNOWN`), Relationship (a select), Warmth (choice pills: real radios drawn as 44px pills, `ui/ChoicePills`), Last contact (optional, a date), Next step (optional) and By, Linked saved jobs (a checklist of the saved jobs at the company typed; "Add a company to link the saved jobs there." with none typed), Tags (up to 5; Enter adds one, each has "Remove the tag <tag>", a second one the same but for case is not added) and the Private note. A missing name or company, or a date for a next step with no words, is said under the field ("A contact needs a name.", "A contact needs a company. Add where <first name> works.", "Say what the next step is, or clear its date."), the field marked invalid and focused. A field left empty is taken off the contact. Adding opens the new contact's page. At 500 contacts (`MAX_CONTACTS`) Add a contact is off and says "You have 500 contacts, the most CareerOS keeps. Remove someone to add another."
- **Remove** removes the contact at once with its interactions and its id from every event's follow-up list (model.md, Network), goes back to the Network tab and says "Removed <name> from your contacts" with "Undo", which puts all of it back, with focus on the contact's link. A conversation's Contact card removes the same way.

## Known limits

- With two saved contacts at one company, the job conversation's referral ask is to the first of them, so Draft a note on the second one drafts to the first (#418).

# Networking coach and outreach plans (2.1)

Status: written for #357 with the owner's standing choice of the recommended options. The owner approves it on the PR that builds it.

PRD v2.1 sections 5 (principle 7), 8.3, 9.10, 10, 11.1 and 16 (D4, decision C).

## The Networking coach (2.1)

- **Definition.** Role name "Networking coach". Voice: the placement-agent persona's "What you care about" and "How you talk". Rules: against the persona's blind spot ("Never set a quota or a count of messages to send; offer one step at a time"), then the shared rules. Tools: `listContacts`, `proposeContact`, `draftMessage`, `listJobs`, `getJob`, `saveOutreachPlan`, `handOver`, `profileStatus`.
- **What it leads:** outreach plans, contacts and drafts. It hands back to the Career coach for fit reads and the resume, and to the Interview coach for interviews.
- **The empty conversation:** "I'm the Networking coach. I help you find a way in at the jobs you saved, one step at a time." Starter prompts: "Make me an outreach plan", "Who should I ask about my saved jobs?", "Draft an informational interview request".

## Contacts, for the Networking coach

- Only the contacts the person added. CareerOS has no contact data and never reads contacts from LinkedIn, mail or anywhere else.
- Claude sees a contact only as its id and the saved jobs at the same company (`listContacts`, #451). Never a name, a note, a company or how they know each other.
- Code puts names into finished drafts and the outreach card. A contact is never invented: a sentence naming a person the person never added fails the claim check (`name` or `term-not-in-records`).

## The outreach plan

First, the people not tied to a saved job (#475, the senior executive: a senior search often starts with a person, not a posting). Each contact the person added who is a search firm or recruiter, or who works at a company with no saved job still to apply for, gets one step that starts from them: a search firm or recruiter is told what the person is looking for ("When you're ready: tell Jane Moss at Heidrick Partners what you’re looking for, and ask for a conversation."); anyone else is asked for a conversation about the search ("When you're ready: ask Ana Ruiz at Initech for a conversation about your search."). A contact given an ask for a job in the plan gets no second step (`peopleFirst` in `features/chat/outreach.ts`).

Then the way in for each saved job, in the PRD's order (principle 7):

1. A contact the person added at that company: ask them for a referral (the referral draft).
2. Otherwise, their own network: ask who knows someone there (the "who do you know" draft).
3. Otherwise, an informational interview with someone in that team (the informational draft).
4. Otherwise, apply, with the tailored resume.

- **`saveOutreachPlan`** (propose): `{ targetIds? }`, the saved jobs to cover, or every job not yet applied to and not marked Skip. Code builds the steps; Claude only offers it. With no such job, it still offers the plan when the person added a contact, so a search can start from a person; it refuses ("An outreach plan works from your saved jobs still to apply for and the people you added, and there are none yet.") only with neither. Claude is told only the job ids; which contacts get a step is worked out by the card, live.
- **The Outreach plan card,** drawn by code: one step at a time, worded as an offer ("When you're ready: ask Priya Okonkwo at Acme for a referral"), with **Draft it**, **Done** and **Not this one**. Then the next step. Done on an ask (a referral, the person's network, a conversation) moves that job on to applying, since an ask still needs an application; Done on applying finishes the job (the 2.1 panel). The steps say "an introduction, or a conversation about the role", never "a referral" alone, so they read right at any level. Never a daily quota or a count to hit. "Save plan" saves it as a plan of kind `outreach` (`targetIds`, `done`), with the other plans.
- Done and Not this one are kept on the plan. A job removed later drops out of the plan.
- **A day to check back (#474, the placement agent).** On an ask, the card has an optional, labelled date field, "Check back on", set to a week from today to start with. Done with a day saves it on the job as its `dueOn` and as a next step the person set (`nextStepBy: 'person'`), for example "Check back with Priya Okonkwo about the Product Manager role at Acme on 2026-12-07." The plan skips that job until the day comes, and Today's list of what to do keeps that step quiet until then (its Next steps list still shows it, with the day). Done with the field empty saves no date, as before. It is one date the person picks, never a count. No new field: `dueOn` and the next step are the job's own, and a new status clears both as it always has. With every job left waiting, the card says "The rest of your jobs wait for the day you picked to check back. They come back here on that day."
- **A contact is asked once (#474).** A contact is offered for the first job at their company in the plan only. A later job at the same company goes to the next contact the person added there, else to their own network, so no one is asked for two jobs.
- **A step that starts from a person (#475).** It has **Draft it**, **Done** and **Not this one**, and no "Check back on" day, since there is no job to keep the day on: Done keeps the contact's id in the plan's `done`, Not this one keeps `<contactId>:person` in `passed`, and either finishes that step. A contact added later shows up in the plan on its own. Never a count of people to contact.

## Drafts

Every 2.0 draft rule holds (`docs/specs/chat.md`, Drafts): templates by code, the person's confirmed facts only, a contact's name from the contact, never a note.

**A note about the search (#475).** Draft it on a step that starts from a person makes a draft of kind `search`: about no one job (its `targetId` is empty, like a pitch) and always to one contact (`contactId`; a backup without it is refused). The card draws it live: "To <name> at <company>", "Hi <first name>,", "I’m looking for my next role: " with what the person wants next in their own words (else a blank, "the kind of role you want next"), the summary to forward from the most recent role and the strongest achievement (confirmed facts only; one waiting on the person shows "Confirm this first"), the ask, "If now isn’t a good time, that’s completely fine." and the sign-off. To a search firm or recruiter the ask is "If you’re working on a search where I could fit, now or later, would you have time for a conversation?"; to anyone else, "Would you have time for a conversation about my search in the next few weeks? I’d value your view, and any introductions you think would help." Its rules: "Says what you’re looking for", "Asks for a conversation, and makes it easy to say no", confirmed facts only and no filler, run again on the person's edit. Claude doesn't word it, and sees it only as "[Card: draft]". A removed contact leaves the note with a blank first name, as for a referral ask.

## Tests

- No Networking coach prompt contains a contact's name or note, whatever tools it calls (`ai/chat.test.ts`).
- A scripted reply that names a person the person never added fails (`honesty/redteam.test.ts`, group "networking").
- The plan's order and its one-step-at-a-time card (`chat.outreach.test.ts`).
- The day to check back: the plan skips the job until then, Done saves it on the job, Done without one saves nothing, and a contact is asked for one job only (`chat.outreach.test.ts`, `chat.outreachCard.test.tsx`).
- A step that starts from a person: a search firm and a contact at a company with no job come first, a plan with no saved jobs still works, the note about the search uses confirmed facts and the contact's name but never their note, Claude never sees the name, and a backup keeps the note only with its contact (`chat.outreach.test.ts`, `chat.outreachCard.test.tsx`, `model/contacts.test.ts`).
