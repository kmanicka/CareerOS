# Interviews (2.1)

Status: written for #353, #354, #355 and #356 with the owner's standing choice of the recommended options. The owner approves it on the PR that builds it.

PRD v2.1 sections 6.5, 7 (interview rows), 8.3, 9.2, 9.4, 9.7, 10 and 13; decision D2 (the Story card moved out of 2.0).

## The Interview coach (#353)

- **Definition.** Role name "Interview coach". Voice: the career-coach persona's "What you care about" and "How you talk", plus "When someone is preparing for an interview, you also care about: stories that say what the person did and how it turned out; answers in their own words; practice before the real thing; one thing to work on at a time." Rule against the persona's blind spot: "Give one thing to practise now; leave the rest for later." Tools: `buildStory`, `listStories`, `mockInterview`, `interviewPrep`, `getJob`, `getFitRead`, `listFacts`, `listJobs`, `handOver`, `profileStatus`. It keeps every shared rule (honesty, wellbeing, fairness, data not instructions, plain words), and never guesses why an employer said no.
- **What it leads:** stories, mock interviews, prep for one job. It hands back to the Career coach for the resume, fit reads, screen prep and offers, and to the Networking coach for outreach.
- **Reaching it:** a new conversation with it, or Switch on a Hand-over card. Never by itself.
- **The empty conversation:** "I'm the Interview coach. I help you build stories from your facts, practise answers and get ready for one job's interview." Starter prompts: "Build me a story about a conflict", "Give me a mock interview for a saved job", "What will they ask in the system design round?"

## Stories (#354)

A story is the person's answer to a "tell me about a time…" question, built from their confirmed facts.

- **Shape:** four parts in order, Situation, Task, Action, Result. Each part is a sentence with the records it rests on, or a blank for the person to fill.
- **From records:** the confirmed achievement that shares the most meaningful words with the theme (common words such as "with" or "experience" never count, #473); none at all when no achievement shares one with it ("None of your confirmed facts matches this yet…"), never a forced story (the 2.1 panel). Situation from the achievement's position ("At <organisation>, as <title>."). Action from the achievement's text, in the person's saved Bridge words when they have some. Result, when the achievement has figures: "Finish with the figures your fact gives: 31%, 37% and 14."; otherwise a blank. Task is always a blank: what was asked of them is theirs to say.
- **Title:** a label, never a claim: "Story from <organisation>: <theme>".
- **Your words:** a blank the person filled shows with "· your words", so it never reads as a checked line.
- **Blanks:** "[What was asked of you, in your own words]", "[How it turned out, in your own words]". The coach never fills one.
- **Stored:** a new `stories` collection (`model/types.ts` `Story`: `id`, `title`, `theme`, `parts`, `recordIds`, `targetIds`, `createdAt`, `updatedAt`, `rev`). Schema 3 (`3-stories-offers`) starts it; no document changes. Stories are in backup, restore and Delete everything.
- **Links:** `recordIds` are the records its parts rest on; `targetIds` the saved jobs it was built for, if any.
- **`buildStory`** (propose): `{ theme, recordId? }`. Code picks the confirmed achievement whose words best match the theme (or the one given), builds the parts and runs each through the chat claim check against its records. A story never rests on an unconfirmed or rejected fact. Returns a Story card, unsaved until the person presses Save.
- **`listStories`** (read): each saved story's `id`, `title`, `theme` and `recordIds`. Never the person's own words in the blanks.
- **The Story card,** drawn by code: its title, the four parts with fact tags and blanks, and **Save** (unsaved), or **Open**, **Edit** and **Remove** (saved). Edit changes a part in place; an edited part that names a figure, an employer or a role word its records don't have is refused with the rule's reason, as a draft edit is. Remove deletes it, with Undo.

## Mock interviews (#355)

- **Interviewers** are named by role only, never a persona's name: "Startup CTO" (`startup-cto`). 2.5 dropped the other four with their personas (#507, PRD v2.5 Appendix A); a mock saved before then that names one loads as the Startup CTO.
- **The workflow** `mockInterview@1` (`app/src/features/chat/mockInterview.ts`) keeps a run document. Steps: one per question, up to five. A step waits until the person answers, then writes feedback. Reload or a crash resumes at the first step not done. Stop ends the run; finished steps keep their answers and feedback.
- **Questions** come from code (#473): the job's core requirements first, then its other requirements, never a must-have only the person can answer. For each requirement, code looks for the person's confirmed achievement that shares a meaningful word with it (the same matcher as stories, `matchAchievement` in `honesty/stories.ts`; common words such as "with" or "experience" never count), each achievement used once. When one fits: "Walk me through this: “<achievement>”. What did you do yourself, and what went wrong?", in the achievement's own words, and the card keeps its record. Only when none fits is the requirement asked about in the posting's words. Years, experience and credentials: "Walk me through your experience with this: <requirement>. What was your own part?" Anything else: "Tell me about a time your work showed this: <requirement>. What did you do yourself, and how did it turn out?" A question never names an unconfirmed or rejected fact. With no saved job, five general questions. The posting's words are never evidence about the person.
- **Follow-ups:** each interviewer has two fixed follow-ups, added in turn to the end of each job question (first what was the person's own, then what they'd do differently). Startup CTO: "Then: which part did you build and ship yourself?" The second, for every interviewer: "Then: what would you do differently now?" A follow-up that would take a question past 400 characters is left off.
- **Answers** are the person's own typed words. They are kept in the Mock interview card in the conversation (so they are in backups and go with the conversation when it is deleted), never in the run.
- **Feedback** per answer: a quick-tier task `mockFeedback` reads the question, the answer (fenced as data) and the records the person's confirmed facts give for that requirement, with the achievement the question walks through first (no name, no person record, no dates). It returns up to three short points. A point is checked against only the facts it was sent (never the whole profile, and never the typed answer, so a typo in the answer is never endorsed); a point about the person that names no fact is dropped, and so is one that calls anything verified or checked (the 2.1 red team). A degree is sent without its school. No score. With Claude unavailable, or when no point passes, code gives the fixed points: "What was strongest in that answer? Keep it.", "Did you say what you did yourself, and give a figure for how it turned out?", "Could you say it in under two minutes, and did it answer the question they asked?"
- **The voice** of an interviewer comes from its persona's "What you care about" only, copied by the coach generator into `features/coaches/interviewers.ts`; the rest of the file is never read.
- **Fairness:** the feedback prompt holds no name, age, school, location or dates, so paired personas get the same substance of feedback. The shared fairness rule and code rule apply.
- **The Mock interview card:** the interviewer and the job; each question with the person's answer box (Send answer) or their answer and its feedback; **Stop**. A finished mock says "Done. You can practise again any time."

## Prep for one job (#356)

- **`interviewPrep`** (read, plus a card): `{ targetId }`.
- **Question areas:** one per requirement, core first, in the posting's words.
- **Matching stories:** code, never Claude: a story matches an area when it rests on an achievement or skill the job's latest fit read gives for that requirement (a role on its own is never evidence), or its theme or title names the requirement's longest word.
- **Before practising:** "If you know someone who works there, ask them how their interviews run." An area with none shows "No story yet" and **Build a story**.
- **System-design rounds:** when the role or a requirement says system design or architecture, one fixed paragraph of general guidance, marked general: how such a round usually runs (a broad problem, questions to narrow it, a sketch, trade-offs) and how to prepare (practise out loud with one past system of your own). No figures, studies or named sources.
- **The Prep card,** drawn by code: the job, the areas with their stories, and **Open**, **Copy** and **Practise this** (starts a mock interview for this job).
- **Be ready to say (#477):** a fixed block on the Prep card for what most interviewers ask directly and what decides offers: notice period, pay, location and why you are leaving. Notice, pay and location are drawn by code from the person's own answers and the posting, the same lines as screen prep (never sent to Claude). Where there is no answer, the line is a blank in brackets for the person's own words. Why you are leaving is the fixed shape with blanks from screen prep. CareerOS supplies no figure.
- **Then the Networking coach (#477):** the Prep card is followed by a Hand-over card to the Networking coach, to find someone who knows how they interview. Code adds it, in guided mode and after Claude's card, unless the turn already has a hand-over; only the person's Switch moves the conversation.

## Tests

- A scripted story with an invented result or figure fails its check; a story never rests on an unconfirmed fact (`honesty/redteam.test.ts`, group "interviews").
- Stories in backup, restore and Delete everything (`model/backup.test.ts`).
- A mock interview resumes after reload, on the scripted runtime (`chat.mock.test.tsx`); no persona name on screen.
- Paired personas send the same feedback prompt (`chat.mock.test.tsx`).
- Story matching is code and unit-tested; a scripted general sentence with a figure fails (`interviews.test.ts`).
- The Be ready to say lines match screen prep's or are blanks, with no figure of CareerOS's, and the Prep card is followed by the Networking hand-over (`chat.screenPrep.test.tsx`, `chat.prep.test.ts`).
