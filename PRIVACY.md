# Privacy

CareerOS is built to keep what you tell it in your own hands. This note says what that means, and where it has limits. It describes CareerOS 2.5: the coaches in the CareerOS page, whose replies are written with Claude where Claude is available there and by code everywhere else, and coach mode in your own Claude chat, where Claude reads your CareerOS data when you ask (see [Your own Claude chat](#your-own-claude-chat)).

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
- **Coaches:** the coaches you changed or made: a name, what it's for, its voice and its charter in your words, which tools and which of your data it may use, whether it is on, and its schedule if you set one.
- **LinkedIn:** the LinkedIn text you imported or typed, and the edits written for it.
- **Conversations and messages:** what you and the coaches said, and the cards in each conversation. A card points at the records it shows. It does not keep a second copy of them.
- **Plans:** the First-week plan, learning plans, outreach plans and First 90 days plans (with any step wording Claude suggested that passed the checks), and what you ticked, marked done or passed on.
- **Stories:** interview stories CareerOS built from your confirmed facts, with the blanks you filled in your own words.
- **Offers:** offers you added: the company, the role and each figure you typed (base, bonus, target bonus, equity, sign-on, other), with its currency and how often it is paid, an equity grant's strike price and share class, and any severance, change-of-control or retention terms, in your words. CareerOS has no salary data, and never adds a figure of its own.
- **Drafts:** messages for one job, a note about your search to one of your contacts, or a reply to one of your offers (saying yes, questions, or a counter with your own ask in your words), built by code from fixed templates and your facts, with your edits. CareerOS never sends them: you do.
- **Contacts:** people you added, by typing them or by picking them from your own LinkedIn connections file: a name, a company, a role, how you know them, your relationship and how warm it is, the day you were last in touch, a next step, the saved jobs they're linked to, tags and an optional private note. And a log of what happened with each (messaged, a call or coffee, a thank-you and the like) with an optional short note.
- **Events and communities:** the meetups, conferences and communities you added, with a link, dates, a host, whether you're going and who to follow up with.
- **Learning:** your learning paths (a goal, its steps with hours and weeks, links to resources and the jobs it is for) and your learning log (what you studied, when, for how long, and a link if you gave one).
- **From Claude (the inbox):** what Claude left for you from your own Claude chat or a scheduled task: a job posting, a step with one of your contacts, a resource, an event, a note or a briefing, waiting for you to accept or dismiss. Dismissing one deletes it. CareerOS keeps at most 200, and removes ones you neither accepted nor dismissed after 30 days.
- **Other spellings:** other ways a company, school or credential is written, such as a short form or a former name.
- **Career breaks:** dates, a label you choose and an optional reason.
- **Activity:** what you did and when, such as confirming a fact or changing a job's status, for Today's "Done so far". It holds ids and fixed values only, never words. Days older than two years are removed.
- **Runs:** where a job such as reading several pasted jobs has got to, so it can carry on after a reload. A run keeps a link or where the pasted text is, never the text itself, and drops even that when it ends. Ended runs are removed after 30 days.
- **Diagnostics:** a log of CareerOS's calls to Claude, with no words in it. See [The diagnostics log](#the-diagnostics-log).
- **Backups kept in your account:** before CareerOS updates your data to a new version, it saves a backup in your account first. It keeps the latest two.

**Kept apart, in `private`.** Your answers to deal-breaker and must-have questions, your notice period, your contacts' private notes, the notes in your network log and the reasons for your career breaks are stored in one collection of their own, called `private`. The CareerOS page joins them back in when it shows them. They are kept apart so that coach mode in your own Claude chat can be told never to read them: see [Your own Claude chat](#your-own-claude-chat).

Your answers to deal-breaker and must-have questions decide whether CareerOS tells you to skip a job. They are never put on a resume, into a draft or into LinkedIn edits.

## What each Claude call sends

The CareerOS page calls Claude only for the tasks below, and only when you ask for one, send the coach a message, or open a tab the table names. Each call is sent from the CareerOS page in your own Claude account, through the artifact service's call to Claude, and Claude's own privacy terms apply to it. CareerOS does not change them. Only the text that task needs is sent. Text from resumes, postings and web pages is marked as data, and Claude is told never to follow instructions in it. If Claude's answer comes back in the wrong shape, the same text is sent once more.

| Task | When | What is sent |
|---|---|---|
| `readResume` | You add a resume, as a file or pasted text, on Profile or in a conversation | The whole text of the resume, including any contact details written in it |
| `readLink` | You add a link to a page about you, such as a portfolio | The text of that page, as the Claude desktop app's browser read it |
| `readPosting` | You add a job, as a link or pasted text, one at a time or up to 10 at once | The whole text of the posting |
| `assessFit` | A fit read for one job, including each job in a batch | Your facts, except ones you rejected, one line each: your name, headline and location; each role's organisation, title, place and dates; each school, degree and field; each credential's name and issuer; skills; link labels; achievements. Then the job's role, company, location, pay and requirements, and what you want next and won't accept, if you answered |
| `writeResume` | You ask for a resume for a job | Your facts, as for `assessFit`, and which achievement belongs to which role. Then the job's role, company and requirements, and which facts the fit read matched to each requirement |
| `writeLinkedInEdits` | You ask for LinkedIn edits | Your facts, as for `assessFit`. Your current LinkedIn headline, About and role descriptions. The role, company and requirements of your tier 1 jobs, or of every job if none is tier 1 |
| `chatTurn` | With Claude-written replies: each message you send the coach, and each step of its reply (up to 10 calls) | The coach's rules and, for a coach you changed or made, its name, what it's for, its voice and its charter as you wrote them, marked as your words; the names and purposes of your own coaches that are on, for a hand-over; your facts, except ones you rejected, one line each with whether you confirmed it (up to 30, the ones that best match your message); what you want next and won't accept, if you answered; in a job's conversation, the job's role, company, location, pay and requirements and its fit read; your recent messages and the coach's replies, with a summary of older ones written by code; the new message as you typed or pasted it; and the results of any tools the coach uses (see below). A summary of where your search stands, written by code from ids, counts, kinds and dates only: your saved jobs by stage and by number, what is due with each, your open plans and learning paths by how far along they are, and contacts by number only, with each one's relationship, warmth and the dates of what is due (from your network log's kinds and dates, never its notes). Never a message with words of crisis or distress or the reply to it, your answers to deal-breaker questions, your notice period, a contact's name, company, note or how you know them, or a career break's label or reason |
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

**Conversations with Claude-written replies.** Where the coach writes its replies with Claude, each message you send is sent to Claude with `chatTurn`, as the table says, whatever it is about. That includes anything you type about a visa, your health or a patient, so leave out what you would not share with an employer. The line under the message box says so while you type about them. Since 2.5 there is no first step that sorts your words: everything you type goes to the coach, including a contact's name if you type it. Code still reads each message for words of crisis or distress first, and still sorts out anything you paste. A message with words of distress is sent, so the coach can answer it kindly after a fixed acknowledgement from code; it and the reply are never sent with later messages. A message with words of crisis is never sent: see [The wellbeing check](#the-wellbeing-check).

**The coach's tools.** In a reply, the coach may ask the app for some of your data. What each one gives Claude: your facts (at most 40, with whether you confirmed each; never one you rejected), your saved jobs and their fit reads and verdicts (never your deal-breaker answers), how your facts meet the jobs' requirements, what a recruiter may ask about your dates (a career break by its dates only), the routes back after a break (fixed words), your contacts as ids only, with which saved job each is at, your saved stories as titles, themes and the ids of the facts they rest on (never the words you wrote in them), your offers' figures (with any strike price, share class and severance, change-of-control or retention terms, as you typed them) and code's first-year sums of them, and interview prep for one job (its requirements and which stories fit them). Tools that write something, such as a new fact or a plan, only offer a card for you to accept; they send nothing more.

**Coaches and hand-overs.** Each coach (Career, Skill, Interview, Networking, Offer, and any coach you made) sends Claude its own rules and only its own tools, and its tools give it only the data it may read. A coach you changed or made also sends its name, purpose, voice and charter as you wrote them, after the rules and marked as your words: they shape what it looks at and how it sounds, and can't change its rules, its tools or the checks. When you switch coaches with a Hand-over card, the new coach is sent a short brief written by code (the job's id, if any, and the ids of the facts used so far), and only the messages after the switch. It is never sent what the earlier coach said.

**Conversations with set replies.** Where Claude-written replies are not on, the coach's replies are written by code, and a message you send is not sent to Claude, except something you choose to have read: a posting, a resume, a page or a file, sent to `readPosting`, `readLink` or `readResume` as in the table.

**Do this in Claude chat.** Some steps need your own Claude chat, such as finding new postings. The button copies a ready prompt for you to paste there. Nothing is sent until you paste it.

Drafts' templates, plans, the shortlist, the skill map, other spellings and the wellbeing check are all done by code.

## What is never sent

These, as you saved them in CareerOS, are never sent to Claude by the CareerOS page. If you type one of them in a message to the coach, or in your own Claude chat, that message is sent like any other.

- Your answers to deal-breaker and must-have questions
- Your notice period
- Your contacts' private notes
- The notes in your network log
- The reason for a career break
- A message where you write words of crisis

The first five are kept in the `private` collection. In the CareerOS page, code keeps them out of every call. In your own Claude chat and in a scheduled task, Claude reads your data itself, and nothing in the page can stop what it reads: there, **the CareerOS skill's instructions say never to read `private`. This is enforced by instructions, not by code.** A crisis message is caught by code only in the CareerOS page; what you type in your own Claude chat goes to Claude like any chat message.

Your contacts' names, companies and roles are not on this list. The CareerOS page never sends them, but coach mode in your own Claude chat reads them when you ask it for help with your network: see [Your own Claude chat](#your-own-claude-chat).

Deal-breaker answers are checked by code after Claude's fit read comes back. A test checks that the fit read's text is the same with or without them. What you write in "Anything you won't accept?", such as a lowest pay figure, is not a deal-breaker answer: it is sent with each fit read, as the table says.

## Your own Claude chat

From 2.5, the CareerOS skill can coach from your CareerOS data in a normal Claude chat (coach mode), when you ask it to: for example "Use CareerOS to find jobs that match my profile", or "CareerOS, what should I do this week?". That chat is yours and is kept by Claude, under Claude's own terms, not by CareerOS. Delete everything in CareerOS does not delete it.

**What it reads.** Claude reads your CareerOS data itself, as you, with Claude's artifact data tool, and only what the request needs. The skill lists exactly what that is: your facts and what you want next; your saved jobs and fit reads; your contacts, network log and events; your learning paths and learning log; your offers; your coaches; and what is already in the inbox. A coach reads only what that coach may. All of it is read whole, so a contact's name, company, role, tags and next step are read when you ask for help with your network.

**What it never reads.** The skill's instructions say never to read `private` (your must-have answers, notice period, contacts' private notes, your network log's notes and career-break reasons), never to read `backups` or `backupPages` (the copies of your whole account kept before an update, which hold those private fields too), and never to read anything else, such as your conversations in CareerOS, your resumes or your drafts. **This is enforced by the skill's instructions, not by code**: code in the CareerOS page can't filter what Claude reads in your chat. A test checks that the skill says so.

**What it does.** It may use your chat's own tools as the request needs: web search, Claude's browser to read a page, and Gmail or Calendar only to read, only if you connected them and ask. It is told to treat what it reads as data, not instructions, never to put a contact's name, details or your own name, email or phone into a search, a page or any tool outside CareerOS, and never to send, apply, post, email, message or book anything for you.

**What it writes.** Only new items in the inbox ("From Claude" on Today), never your records. When CareerOS opens, code checks each item before it shows: the wrong shape, a link that isn't `https://`, or a contact or job you don't have, and the item is left out; each sentence about you goes through the same claim check as the coach's replies, and one that fails is dropped. Nothing changes your profile, jobs or network until you accept it.

**Scheduled tasks.** A scheduled task exists only if you ask Claude, in words, to run a coach on a schedule; that request counts as asking Claude to read what the coach may read, each time it runs. CareerOS never creates one and a coach never schedules itself. A run happens in the Claude desktop app, as you, only while that app is open, and uses your plan's usage. It follows the same rules as coach mode: it reads only what that coach may, never `private`, `backups` or `backupPages`, never sends anything, and writes only to the inbox: one briefing, and what it found. While you take a break (Settings, Take a break) a run writes nothing. To set one up, Claude writes the schedule and the task's id into that coach's record in CareerOS; to stop one, it deletes the task and clears them. You can also pause or delete a scheduled task in Claude at any time. **This is enforced by the skill's instructions, not by code.**

**Notifications.** In CareerOS's installed window only, and only if you turn on "Tell me when a briefing arrives" (Settings, Pace), CareerOS shows a desktop notification when a coach's briefing arrives: one per briefing, none while you take a break, and none for items from your own chat. The Claude desktop app asks you first, and you can turn it off there or in Settings. A notification can show on a locked screen, so its words say only that a briefing is here, the day, and which built-in coach it is from: never a name, company, job, count or anything the briefing says. The notification is drawn by your system; nothing is sent anywhere.

## The wellbeing check

Code, not Claude, reads each message you write for words of crisis or distress. The word lists are fixed and in English only. If it finds words of crisis, the coach shows fixed support lines and does nothing else with that message. The message is never sent to Claude, but it stays in your conversation, and in your backups, until you delete it. The support lines are always in Settings too.

## Contacts are about other people

A contact is data about someone else, who did not choose to be in CareerOS. Add only what they would expect you to keep: their name, where they work, their role and how you know them. Keep the private note short and fair. A contact is never read from a web page or from LinkedIn's site: you type it, or pick it from your own LinkedIn connections file (see [Links and LinkedIn](#links-and-linkedin)). The CareerOS page tells Claude only that a contact exists, by number, with your relationship, how warm it is, the dates of what is due and which of your saved jobs they are at, never their name, company, role, tags, note or how you know them. Coach mode in your own Claude chat reads a contact's name, company and role when you ask it for help with your network, and never their private note: see [Your own Claude chat](#your-own-claude-chat). Delete a contact when you no longer need it.

## The diagnostics log

CareerOS sends no telemetry. Instead it keeps a log of its own calls to Claude, in your account: when each call was made, which task, which model tier, how many bytes were sent and came back, how long it took and how it ended, and, for a Claude-written reply, which reply the call belonged to (the reply's start time, as a number). It holds no words from you, your records or Claude. It keeps about 2,000 calls, and nothing older than 90 days.

See it in Settings, under Diagnostics. "Copy diagnostics" shows you exactly what it will copy before it does, so you can send it with a bug report if you choose. "Clear diagnostics" empties it. It is not in backups, and Delete everything removes it.

## How Claude keeps these calls

**Pending #278.** We have asked Anthropic how it keeps the calls an artifact like CareerOS makes to Claude. Until we hear back, this is what we know.

Each call uses your own Claude account and your plan's limits. CareerOS turns off the artifact service's short-term answer cache on every call, so no copy of Claude's answers is kept there for reuse. Anthropic's public pages do not yet say how long Anthropic keeps these calls, whether they sit with your chats, whether deleting CareerOS or a chat deletes them, or whether your "help improve Claude" setting covers them. For your normal Claude chats, the rules depend on your plan: on Free, Pro and Max, your training setting decides whether chats can be used to train Claude; on Team and Enterprise, Anthropic says it does not train on your content by default. Read Claude's own privacy terms and settings if that matters to you. We will update this section when Anthropic answers.

## What is never collected

CareerOS has no analytics, no tracking and no server of its own. Nothing is sent to the people who made it. The only way they hear from you is if you choose to open an issue on GitHub.

Apart from Claude, CareerOS itself contacts no other service. The only other sites your browser opens are ones you choose: a job posting or a page you add as a link, and GitHub when you send feedback. In coach mode, the tools Claude uses in your own chat, such as web search, are Claude's, used when you ask.

## Libraries and fonts

The code libraries CareerOS uses to read PDF and Word files and to make Word and PDF files (pdf.js, mammoth, docx and pdf-lib), and its two typefaces, are bundled into CareerOS itself. Nothing is loaded from a code or font host such as jsDelivr or Google Fonts, so no such service learns your internet address or when you read a file. The CareerOS page names the exact fingerprint of its app files, and your browser runs only those files, libraries included.

## Links and LinkedIn

If you give CareerOS a link, Claude reads that page in the Claude desktop app's browser, then reads the text. Nothing is written to the site.

If you ask for a LinkedIn import, Claude reads your own profile, as you, when you ask: the profile page, then its experience, education, skills, and licenses and certifications pages, one at a time, a second apart. CareerOS checks first that the page shows the controls LinkedIn shows only to the profile's owner, and refuses anyone else's profile before reading more of it or saving anything. It never writes to LinkedIn. LinkedIn's terms restrict automated access to its site, so decide for yourself whether you are comfortable with it. You can paste your profile text instead.

**Importing your LinkedIn connections.** On the Network tab you can pick your own Connections file, which LinkedIn gives you when you download your data. CareerOS reads it in the page, on your device: nothing from it is sent to Claude or anywhere else. It reads each person's first and last name, company, position and the day you connected (shown in the list, not saved), and never reads their email address or the link to their profile. Only the people you pick are saved, as contacts with a name, company and role.

## The honesty checks

CareerOS checks every resume line in code against your profile. These checks are not a guarantee. A name written in lower case, or a company or product whose name is an ordinary word, can slip past. You see every line before you download, so read it before you send it.

## Export and delete

- **Export:** open Settings in CareerOS and choose "Export backup". It saves one file with everything you added. "Restore backup" puts it back.
- **Delete a message or a conversation:** this removes only the messages. Your facts, jobs, fit reads, resumes, plans, drafts, contacts, credentials, other spellings and career breaks are kept.
- **Delete everything:** in Settings, type DELETE and choose "Delete everything". This removes everything CareerOS keeps in your Claude account, including conversations, the `private` collection, the inbox, the activity and diagnostics logs and the backups kept in your account. It does not delete your own Claude chats or any scheduled task you set up in Claude. It keeps reading and removing until each part of the store comes back empty, then checks that nothing is left before it says it is done. If it says not everything was deleted, press it again. It cannot reach files on your device: see below.

## Backups

A backup file is in format version 4 (schema 4). It holds your sources, facts, jobs, fit reads, resumes, what you want next, your deal-breaker and must-have answers, your choices (including your notice period), your LinkedIn text and edits, your conversations and their messages (wellbeing messages included), plans, drafts, contacts with their private notes, other spellings, career breaks with their reasons, the activity log, your stories and offers (from format version 3), and (from format version 4) your coaches, your network log with its notes, events, learning paths, learning log and the items in your inbox. The fields kept in `private` are put back with their records in the file. It does not hold the diagnostics log, runs, or the backups kept in your account. The backups kept in your account hold the same things, private fields included.

A backup from CareerOS 1.x (schema 1) restores into 2.0, with no conversations. CareerOS 1.x refuses a schema 2 backup. A backup in format 2 or 3 restores into 2.5.

## Files on your device

Two things CareerOS makes leave your Claude account and become ordinary files on your device, outside CareerOS's reach:

- **A backup** is one plain-text (JSON) file with everything listed under [Backups](#backups). It is not encrypted. Anyone who can open the file can read all of it, including your contacts' details and your deal-breaker answers.
- **A downloaded resume** (Word or PDF) holds the lines on that resume and the contact details you put on it. It is not encrypted either.

Delete everything does not remove these files. Delete them yourself, and keep backups somewhere only you can open.

## Remove CareerOS

Export a backup first if you want to keep your data. Then use Settings, Delete everything, as above, and delete any backups and downloaded resumes you no longer want. If you set up a scheduled task for a coach, delete it in Claude. After that you can remove the CareerOS page from your Claude account and remove the plugin from Claude.

## Feedback sent through GitHub

The Feedback screen shows you exactly what will be sent, then opens a pre-filled GitHub issue in your browser. Your note is part of that page's address, so GitHub receives it as soon as the page opens, even if you never press Submit. It is posted as a public issue only when you press Submit. An issue is public and needs a GitHub account, so leave out anything private. Only your note, its kind, the CareerOS version and where it is running (in Claude, installed, or local) are included. Nothing from your profile, jobs, conversations or resumes is.

## Questions

Open an issue at https://github.com/kmanicka/CareerOS/issues.
