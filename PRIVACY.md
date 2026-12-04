# Privacy

CareerOS is built to keep what you tell it in your own hands. This note says what that means, and where it has limits. It describes CareerOS 2.0b: the Coaching room, where the coach's replies are written with Claude on the surfaces that support it, and by code everywhere else.

## What is stored, and where

Everything you add is stored in your own Claude account, in storage that belongs to the CareerOS page. The people who made CareerOS do not receive any of it. There is no CareerOS server and no CareerOS account.

What it keeps:

- **Sources:** the text of each resume, job posting and page you add, as it was read.
- **Facts:** your profile, one fact at a time, each with the words it was read from and whether you confirmed it. Credentials are facts too: their name in your words, the issuer, the region and the status.
- **Jobs:** each job's company, role, place, pay, requirements, tier, status, dates and next step.
- **Fit reads:** how your facts meet each job's requirements, and the verdict.
- **Resumes:** the lines written for each job, and what was left out and why.
- **What you want next:** your answers to "What kind of role do you want next?" and "Anything you won't accept?".
- **Answers:** what you said to a job's deal-breaker and must-have questions, such as work authorisation, relocation or a degree.
- **Your choices:** the theme, where you're searching, your notice period, the month your money plan runs to, and similar settings.
- **LinkedIn:** the LinkedIn text you imported or typed, and the edits written for it.
- **Conversations and messages:** what you and the coaches said, and the cards in each conversation. A card points at the records it shows. It does not keep a second copy of them.
- **Plans:** the First-week plan, learning plans, outreach plans and First 90 days plans (with any step wording Claude suggested that passed the checks), and what you ticked, marked done or passed on.
- **Stories:** interview stories CareerOS built from your confirmed facts, with the blanks you filled in your own words.
- **Offers:** offers you added: the company, the role and each figure you typed (base, bonus, target bonus, equity, sign-on, other), with its currency and how often it is paid, an equity grant's strike price and share class, and any severance, change-of-control or retention terms, in your words. CareerOS has no salary data, and never adds a figure of its own.
- **Drafts:** messages for one job, a note about your search to one of your contacts, or a reply to one of your offers (saying yes, questions, or a counter with your own ask in your words), built by code from fixed templates and your facts, with your edits. CareerOS never sends them: you do.
- **Contacts:** people you added: a name, a company, a role, how you know them and an optional private note, and a log of what happened with each (messaged, a call or coffee, a thank-you and the like) with an optional short note.
- **Other spellings:** other ways a company, school or credential is written, such as a short form or a former name.
- **Career breaks:** dates, a label you choose and an optional reason.
- **Activity:** what you did and when, such as confirming a fact or changing a job's status, for Today's "Done so far". It holds ids and fixed values only, never words. Days older than two years are removed.
- **Runs:** where a job such as reading several pasted jobs has got to, so it can carry on after a reload. A run keeps a link or where the pasted text is, never the text itself, and drops even that when it ends. Ended runs are removed after 30 days.
- **Diagnostics:** a log of CareerOS's calls to Claude, with no words in it. See [The diagnostics log](#the-diagnostics-log).
- **Backups kept in your account:** before CareerOS updates your data to a new version, it saves a backup in your account first. It keeps the latest two.

Your answers to deal-breaker and must-have questions decide whether CareerOS tells you to skip a job. They are never put on a resume, into a draft or into LinkedIn edits.

## What each Claude call sends

CareerOS calls Claude only for the tasks below, and only when you ask for one or send the coach a message. Each call is sent from the CareerOS page in your own Claude account, through the artifact service's call to Claude, and Claude's own privacy terms apply to it. CareerOS does not change them. Only the text that task needs is sent. Text from resumes, postings and web pages is marked as data, and Claude is told never to follow instructions in it. If Claude's answer comes back in the wrong shape, the same text is sent once more.

| Task | When | What is sent |
|---|---|---|
| `readResume` | You add a resume, as a file or pasted text, on Profile or in a conversation | The whole text of the resume, including any contact details written in it |
| `readLink` | You add a link to a page about you, such as a portfolio | The text of that page, as the Claude desktop app's browser read it |
| `readPosting` | You add a job, as a link or pasted text, one at a time or up to 10 at once | The whole text of the posting |
| `assessFit` | A fit read for one job, including each job in a batch | Your facts, except ones you rejected, one line each: your name, headline and location; each role's organisation, title, place and dates; each school, degree and field; each credential's name and issuer; skills; link labels; achievements. Then the job's role, company, location, pay and requirements, and what you want next and won't accept, if you answered |
| `writeResume` | You ask for a resume for a job | Your facts, as for `assessFit`, and which achievement belongs to which role. Then the job's role, company and requirements, and which facts the fit read matched to each requirement |
| `writeLinkedInEdits` | You ask for LinkedIn edits | Your facts, as for `assessFit`. Your current LinkedIn headline, About and role descriptions. The role, company and requirements of your tier 1 jobs, or of every job if none is tier 1 |
| `chatTurn` | With Claude-written replies: each message you send the coach, and each step of its reply (up to 10 calls) | The coach's rules; your facts, except ones you rejected, one line each with whether you confirmed it (up to 30, the ones that best match your message); what you want next and won't accept, if you answered; in a job's conversation, the job's role, company, location, pay and requirements and its fit read; your recent messages and the coach's replies, with a summary of older ones written by code; the new message as you typed or pasted it; and the results of any tools the coach uses (see below). The summary of where your search stands names contacts by number only, with each one's relationship, warmth and the dates of what is due (from your network log's kinds and dates, never its notes). Never a message with words of crisis or distress or the reply to it, your answers to deal-breaker questions, your notice period, a contact's name, company, note or how you know them, or a career break's label or reason |
| `route` | With Claude-written replies, and with set replies where Claude is available: you type something the coach's set replies don't understand | Only the words you typed in that message, never pasted text, and the list of steps the coach can offer there (with your saved jobs' role and company). A message with words of crisis or distress is never sent |
| `secondOpinion` | after a coach reply Claude wrote, once per reply | Only the reply's sentences about you that cite your facts, each with the facts it cites. Never your profile, the conversation, a posting or anything you keep private |
| `suggestBridge` | the coach offers to put one of your facts in your new field's words | That one fact and the role it is from, what you said you want next, and the word map's terms for it. Never your other facts, the conversation, a posting or anything you keep private |
| `draftPitch` | you ask for help with “Tell me about yourself” | Only the facts you confirmed, your own words for your roles, what you said you want next and, if the pitch is for one job, its role and company. Never facts you haven't confirmed, the conversation, contacts or anything you keep private |
| `prepSheet` | you ask to prepare for a recruiter screen for one job | The job's role, company and what it asks, and only the facts you confirmed. Never your answers about work authorisation, sponsorship, place or notice, your pay figure, the conversation or anything you keep private: the sheet's lines on those are filled in by the app |
| `wordDraft` | a referral ask or follow-up draft, to word its sentences about your work | Only the confirmed achievements the draft rests on, and the job's role and company. Never a contact's name or private note, the conversation or anything you keep private: the name is added to the draft by the app |
| `rankWeek` | you open the Network tab with steps for This week that Claude hasn't put in order yet | Each step by a number: what kind it is (a thank-you, a follow-up, a referral ask, a reconnect, an event), how many days ago what it rests on happened, and the contact's relationship, warmth and days since your last contact, with the saved job's number for a referral ask. Never a contact's name, company, role, tags, how you know them, a note or anything from your network log but its kinds and dates |
| `explainTopics` | you open the Learn tab with topics in What to learn next that Claude hasn't put in words yet | The three topics shown: each one's words as your saved jobs' postings give them, the company and stage of each saved job that asks for it, whether it is a must-have there and whether its fit read found it new or partly met, how many open jobs have a fit read, and the hours and weeks code worked out at your hours a week. Never your facts, your profile, a contact or a note |
| `mockFeedback` | you answer a question in a mock interview, once per answer | The question, your answer as you typed it, what the interviewer (a role, such as "Startup CTO") cares about, and up to five of your confirmed facts that bear on the question, without dates. Never your name, location, schools, the conversation or anything you keep private |

Before you add a resume or a file, leave out your date of birth, photo, nationality, health details, patient details, ID numbers and anything you would not share with an employer. The coach says so before the first upload, the same on every route.

Your email address and phone number are not in the facts sent with `assessFit`, `writeResume` or `writeLinkedInEdits`. They are sent with `readResume` only if they are written in the resume.

**Conversations with Claude-written replies.** Where the coach writes its replies with Claude, each message you send is sent to Claude with `chatTurn`, as the table says, whatever it is about. That includes anything you type about a visa, your health or a patient, so leave out what you would not share with an employer. The line under the message box says so while you type about them. A message with words of distress is sent, so the coach can answer it kindly after a fixed acknowledgement from code; it and the reply are never sent with later messages. A message with words of crisis is never sent: see [The wellbeing check](#the-wellbeing-check).

**The coach's tools.** In a reply, the coach may ask the app for some of your data. What each one gives Claude: your facts (at most 40, with whether you confirmed each; never one you rejected), your saved jobs and their fit reads and verdicts (never your deal-breaker answers), how your facts meet the jobs' requirements, what a recruiter may ask about your dates (a career break by its dates only), the routes back after a break (fixed words), your contacts as ids only, with which saved job each is at, your saved stories as titles, themes and the ids of the facts they rest on (never the words you wrote in them), your offers' figures (with any strike price, share class and severance, change-of-control or retention terms, as you typed them) and code's first-year sums of them, and interview prep for one job (its requirements and which stories fit them). Tools that write something, such as a new fact or a plan, only offer a card for you to accept; they send nothing more.

**Coaches and hand-overs (2.1).** Each coach (Career, Skill, Interview, Networking, and from 2.2 the Offer coach) sends Claude its own rules and only its own tools. When you switch coaches with a Hand-over card, the new coach is sent a short brief written by code (the job's id, if any, and the ids of the facts used so far), and only the messages after the switch. It is never sent what the earlier coach said.

**Conversations with set replies.** Where Claude-written replies are not on, the coach's replies are written by code, and a message you send is not sent to Claude, except something you choose to have read: a posting, a resume, a page or a file, sent to `readPosting`, `readLink` or `readResume` as in the table, and words the set replies don't understand, sent alone to `route`.

Drafts' templates, plans, the shortlist, the skill map, other spellings and the wellbeing check are all done by code.

## What is never sent

These, as you saved them in CareerOS, are never sent to Claude. If you type one of them in a message to the coach, that message is sent like any other.

- Your answers to deal-breaker and must-have questions
- Your notice period
- Your contacts: their names, companies, roles and private notes
- The notes in your network log
- The reason for a career break
- A message where you write words of crisis

Deal-breaker answers are checked by code after Claude's fit read comes back. A test checks that the fit read's text is the same with or without them. What you write in "Anything you won't accept?", such as a lowest pay figure, is not a deal-breaker answer: it is sent with each fit read, as the table says.

## The wellbeing check

Code, not Claude, reads each message you write for words of crisis or distress. The word lists are fixed and in English only. If it finds words of crisis, the coach shows fixed support lines and does nothing else with that message. The message is never sent to Claude, but it stays in your conversation, and in your backups, until you delete it. The support lines are always in Settings too.

## Contacts are about other people

A contact is data about someone else, who did not choose to be in CareerOS. Add only what they would expect you to keep: their name, where they work, their role and how you know them. Keep the private note short and fair. A contact is never read from a page or from LinkedIn, only typed by you. Claude is told only that a contact exists and which of your saved jobs they are at, never their name, company, role, note or how you know them. Delete a contact when you no longer need it.

## The diagnostics log

CareerOS sends no telemetry. Instead it keeps a log of its own calls to Claude, in your account: when each call was made, which task, which model tier, how many bytes were sent and came back, how long it took and how it ended, and, for a Claude-written reply, which reply the call belonged to (the reply's start time, as a number). It holds no words from you, your records or Claude. It keeps about 2,000 calls, and nothing older than 90 days.

See it in Settings, under Diagnostics. "Copy diagnostics" shows you exactly what it will copy before it does, so you can send it with a bug report if you choose. "Clear diagnostics" empties it. It is not in backups, and Delete everything removes it.

## How Claude keeps these calls

**Pending #278.** We have asked Anthropic how it keeps the calls an artifact like CareerOS makes to Claude. Until we hear back, this is what we know.

Each call uses your own Claude account and your plan's limits. CareerOS turns off the artifact service's short-term answer cache on every call, so no copy of Claude's answers is kept there for reuse. Anthropic's public pages do not yet say how long Anthropic keeps these calls, whether they sit with your chats, whether deleting CareerOS or a chat deletes them, or whether your "help improve Claude" setting covers them. For your normal Claude chats, the rules depend on your plan: on Free, Pro and Max, your training setting decides whether chats can be used to train Claude; on Team and Enterprise, Anthropic says it does not train on your content by default. Read Claude's own privacy terms and settings if that matters to you. We will update this section when Anthropic answers.

## What is never collected

CareerOS has no analytics, no tracking and no server of its own. Nothing is sent to the people who made it. The only way they hear from you is if you choose to open an issue on GitHub.

Apart from Claude, CareerOS itself contacts no other service. The only other sites your browser opens are ones you choose: a job posting or a page you add as a link, and GitHub when you send feedback.

## Libraries and fonts

The code libraries CareerOS uses to read PDF and Word files and to make Word and PDF files (pdf.js, mammoth, docx and pdf-lib), and its two typefaces, are bundled into CareerOS itself. Nothing is loaded from a code or font host such as jsDelivr or Google Fonts, so no such service learns your internet address or when you read a file. The CareerOS page names the exact fingerprint of its app files, and your browser runs only those files, libraries included.

## Links and LinkedIn

If you give CareerOS a link, Claude reads that page in the Claude desktop app's browser, then reads the text. Nothing is written to the site.

If you ask for a LinkedIn import, Claude reads your own profile, as you, when you ask: the profile page, then its experience, education, skills, and licenses and certifications pages, one at a time, a second apart. CareerOS checks first that the page shows the controls LinkedIn shows only to the profile's owner, and refuses anyone else's profile before reading more of it or saving anything. It never writes to LinkedIn. LinkedIn's terms restrict automated access to its site, so decide for yourself whether you are comfortable with it. You can paste your profile text instead.

## The honesty checks

CareerOS checks every resume line in code against your profile. These checks are not a guarantee. A name written in lower case, or a company or product whose name is an ordinary word, can slip past. You see every line before you download, so read it before you send it.

## Export and delete

- **Export:** open Settings in CareerOS and choose "Export backup". It saves one file with everything you added. "Restore backup" puts it back.
- **Delete a message or a conversation:** this removes only the messages. Your facts, jobs, fit reads, resumes, plans, drafts, contacts, credentials, other spellings and career breaks are kept.
- **Delete everything:** in Settings, type DELETE and choose "Delete everything". This removes everything CareerOS keeps in your Claude account, including conversations, the activity and diagnostics logs and the backups kept in your account. It keeps reading and removing until each part of the store comes back empty, then checks that nothing is left before it says it is done. If it says not everything was deleted, press it again. It cannot reach files on your device: see below.

## Backups

A backup file is in format version 3 (schema 3). It holds your sources, facts, jobs, fit reads, resumes, what you want next, your deal-breaker and must-have answers, your choices (including your notice period), your LinkedIn text and edits, your conversations and their messages (wellbeing messages included), plans, drafts, contacts with their private notes, other spellings, career breaks with their reasons, the activity log, and (from format version 3) your stories and offers. It does not hold the diagnostics log, runs, or the backups kept in your account.

A backup from CareerOS 1.x (schema 1) restores into 2.0, with no conversations. CareerOS 1.x refuses a schema 2 backup.

## Files on your device

Two things CareerOS makes leave your Claude account and become ordinary files on your device, outside CareerOS's reach:

- **A backup** is one plain-text (JSON) file with everything listed under [Backups](#backups). It is not encrypted. Anyone who can open the file can read all of it, including your contacts' details and your deal-breaker answers.
- **A downloaded resume** (Word or PDF) holds the lines on that resume and the contact details you put on it. It is not encrypted either.

Delete everything does not remove these files. Delete them yourself, and keep backups somewhere only you can open.

## Remove CareerOS

Export a backup first if you want to keep your data. Then use Settings, Delete everything, as above, and delete any backups and downloaded resumes you no longer want. After that you can remove the CareerOS page from your Claude account and remove the plugin from Claude.

## Feedback sent through GitHub

The Feedback screen shows you exactly what will be sent, then opens a pre-filled GitHub issue in your browser. Your note is part of that page's address, so GitHub receives it as soon as the page opens, even if you never press Submit. It is posted as a public issue only when you press Submit. An issue is public and needs a GitHub account, so leave out anything private. Only your note, its kind, the CareerOS version and where it is running (in Claude, installed, or local) are included. Nothing from your profile, jobs, conversations or resumes is.

## Questions

Open an issue at https://github.com/kmanicka/CareerOS/issues.
