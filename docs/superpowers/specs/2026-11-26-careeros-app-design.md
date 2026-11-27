# CareerOS app: design

Date: 2026-11-26 · Status: approved by the owner on 2026-11-26 · Owner: Kumaresan Manickavelu

Lines marked **(call)** are decisions Claude made that the owner has not explicitly agreed to. Everything else is the owner's decision or comes from the research.

## 1. Intent

Turn two days of rebuilding a resume and LinkedIn profile with Claude into something any professional in a career transition can use in one sitting. The first users are people who were laid off or are changing careers, many of them not technical. They are overwhelmed, distrust AI resume tools, and cannot tell which jobs are worth applying to.

Why now: layoffs have put many experienced people into the market at once.

## 2. Success

In one month from 2026-11-26:

- CareerOS is listed as a plugin in the official Anthropic plugin directory.
- At least 100 people have used it in a job search.

Stretch: featured in the directory and recognized by Anthropic for design, experience and public good; 1,000+ users.

How "used" is counted **(call)**: directory install count from the submission portal's analytics, plus GitHub stars and feedback issues. The app sends no telemetry.

## 3. Goals, non-goals, anti-goals

**Goals for the first release**

1. Build a profile from a resume file, LinkedIn, and links (GitHub, blog, certificates).
2. Add target jobs by link or pasted text and get an honest fit read: apply, apply with a referral, or skip, with the reason.
3. See at most three gaps to act on per target.
4. Produce a tailored resume (PDF and Word) for a target.
5. Produce LinkedIn edits, reviewed as a redline, and apply them to LinkedIn.
6. Track targets in a ranked list: tier, reason, next step, status, contact.
7. Run a basic mock interview for a target, by voice or typing, with feedback.
8. Send feedback to GitHub issues from inside the app.

**Release order (owner's decision)**

- Day-14 directory submission, the core: goals 1, 2, 3, 4, 6 and 8. LinkedIn is read-only in the core: import, and edits shown as a copy-ready list.
- Updates in weeks 3 and 4: applying edits to LinkedIn (rest of goal 5) and the mock interview (goal 7).

**Non-goals for the first release**

- Finding jobs on job sites, and applying to jobs on the person's behalf.
- Compensation tracking, offer comparison, network management, cover letters.
- Multiple resume templates. One template ships.
- Accounts, servers, payments.

**Anti-goals** (failure even if it works)

- The app invents or inflates a fact, or copies a posting's wording where it is not true.
- It shows a flattering match score, or promises to "beat the ATS".
- It claims a change it did not make. Every edit is shown before and after.
- It helps during a live interview.
- It looks like a generic AI product: gradients, sparkle icons, score rings, emoji, chat bubbles as the main surface.
- It needs a terminal or Python to use.

## 4. Constraints

- Distribution is a plugin, because the directory lists plugins. Submission is through claude.ai/directory/manage; review time is not fixed, so submit by day 14.
- The app is a Claude artifact: a small page plus two supporting files (`app.js`, `app.css`), no server, 16 MB limit, scripts only from the allowed CDNs. pdf.js, mammoth, docx and pdf-lib load from pinned jsDelivr URLs on first use. *Changed 2026-11-27: was one self-contained HTML file; the publish tool requires Claude to read any file it publishes, and a 3 MB file cannot be read in a person's session.*
- AI work happens through the artifact's in-page Claude call (`sample`), which is memoryless and asks consent on first use.
- People outside the owner's organization may not get Claude calls, voice or the browser on a shared link. So each person publishes their own copy.
- The existing Python and RDF engine cannot run in an artifact.
- Reddit could not be read from either browser (blocked), so subreddit rules are unverified.

## 5. Approaches

| | A. App-first | B. Skills plus dashboard | C. Skills only |
|---|---|---|---|
| What ships | Thin plugin that publishes the app; everything happens in the app | Six Python skills in chat; app only displays | Six Python skills |
| Reuse | Folio's code and design; ontology as the spec | Most existing code | All existing code |
| Trade-off | Rewrite of the data model in TypeScript; depends on new artifact features | Split experience, needs Python, Cowork untested | No app, no design case, no voice interview |

**Chosen: A**, by the owner. The goals are non-expert users and recognition for design, and both need one place that works without a terminal.

## 6. What gets built

### 6.1 The pieces

- **The app**: React, TypeScript, Vite, built to three files in `release/`: `careeros.html` (under 4 KB, the page), `app.js` (one bundle) and `app.css`. The four heavy libraries are not bundled; they load from pinned jsDelivr URLs (`BUNDLE_LIBS=1` bundles them as a fallback). It starts from Folio's code (`Claude App/folio`), copied into this repo **(call)**, keeping its design language and its LinkedIn engine.
- **The release artifact**: the maintainer publishes the three files once per version as one artifact in their own account, shared so anyone with the link can open it.
- **The plugin**: one skill, `careeros`, plus only the small page. The skill reads the page, publishes it to the person's own Claude account with its capabilities, and has the platform copy `app.js` and `app.css` server-side from the release artifact (the Artifact tool's `files` map with `{artifact, path}` sources). It tells them how to open and install it, and republishes to the same artifact on update. Data survives a republish. *Changed 2026-11-27: the plugin used to ship and publish one 3 MB HTML file, which Claude cannot read before publishing.*
- **The repo** `github.com/kmanicka/CareerOS`, private during development: source, the plugin, a landing page (README plus GitHub Pages), issue templates, and the marketing drafts. MIT license **(call)**.

Capabilities the app declares: `sample`, `db`, `user`, `desktop`, `downloads`, `dictation`, `tts`, and `mcp` for the Claude app's browser (`host:claude_browser`). Every feature degrades when its capability is absent: typing instead of voice, pasted text instead of reading a link.

### 6.2 Proofs before any feature work

Each is a short throwaway test. If one fails, stop and return to the owner.

1. A plugin skill can publish an artifact with these capabilities, from Claude Code and from Cowork, on an account that is not the owner's.
2. On an individual paid plan, and on a free plan, which of the capabilities are granted.
3. `db` size limits hold a full profile, 100 targets and their documents.
4. The Claude app's browser can read a LinkedIn profile and a job posting on LinkedIn, Greenhouse and Workday.
5. The directory's compliance step accepts a plugin that publishes an artifact and that fills LinkedIn forms.

Accounts: the owner runs the proofs that need a second person, using a family member's accounts. Whether the app may ship for paid plans only, if proof 2 shows Claude calls are missing on free plans, is still the owner's to decide once the result is in.

Fallback for 1 **(call)**: the repo ships the HTML and a one-line instruction to have Claude publish it. Fallback for 5: LinkedIn edits become a copy-ready list and the app does not touch LinkedIn.

### 6.3 Data model

A slim TypeScript model, stored as JSON documents under the person's private `db` path. The ontology in `ontology/` stays in the repo as the reference; the app implements only what the first release needs.

- **Source**: a resume file's text, a LinkedIn import, a page read from a link, or what the person typed. Kept verbatim.
- **Profile records**: positions, education, credentials, skills, links, achievements (situation, action, outcome, numbers, the person's own words).
- **Provenance on every record**: the source it came from, the exact words it was read from, and a review state (unreviewed, confirmed, rejected). A rejected value is never proposed again.
- **Target**: the posting as received, its link and date posted, requirements each with a tier (gate, core, listed, boilerplate), and knockout questions.
- **Fit read**: per requirement a result (met, partly, transferable, new to you) with the records that support it; at most three gaps; a verdict and its reason.
- **Tracker fields on the target**: tier, reason, next step, status, contact. Tiers, from the owner's sheet: 1 Apply this week, 2 Next 2 weeks, 3 Opportunistic, 4 Deprioritize. Statuses: To apply, Applied, Recruiter screen, Interviewing, Offer, Rejected, Withdrawn, Skipped. The app suggests a tier from the fit verdict and the person can change it **(call)**.
- **Documents**: a resume per target whose every line names the records it rests on; one set of LinkedIn edits for the whole profile, written for the tier 1 targets taken together **(call)**.
- **One profile (call)**: the sourced records are the only profile. A LinkedIn import is a source that feeds them, and the app also keeps the last LinkedIn snapshot so the redline compares proposed edits against what LinkedIn shows now. Folio's separate LinkedIn-shaped document does not survive; its field list, redline and form-filling do.
- **Interview**: sessions (questions, answers, feedback) and a story bank.

Backup: export and import of everything as one JSON file.

### 6.4 The honesty rules, enforced in code

These run after every Claude call, without Claude:

- A proposed fact is dropped unless its quoted words appear in its source.
- A resume line is dropped unless every record it names exists and is not rejected.
- A number in a resume line must appear in a record it rests on.
- A name, product, tool, acronym or other proper term in a resume line must appear in a record the line rests on, its position, or the person's skills. A spelled-out number ("doubled", "sixty percent") must appear in those records in the same words. Added 2026-11-27 after review found that made-up facts without digits passed.
- An experience line must rest on at least one achievement, not on the position alone.
- A line Claude writes is dropped if it uses a term from the posting's requirements that none of its records contain.
- Education and credential lines are generated from the current records each time the resume is shown or downloaded.
- Lines resting on unreviewed records are marked "confirm before sending".
- Text from postings and web pages is treated as data: never as instructions, never as markup.

### 6.5 Claude calls

One module holds every call as a named task: read a resume, read a posting, read a link, assess fit, write resume lines, write LinkedIn edits, write interview questions, give interview feedback. Each task has a prompt file, a schema for its answer, and the checks from 6.4. Tasks are the unit a later feature adds to.

### 6.6 Flow and screens

Order follows what coaches recommend: direction, then targets, then tailoring.

```
┌────────────┬──────────────────────────────────────────────┐
│ Jordan R.  │  Targets                          + Add job  │
│            │ ──────────────────────────────────────────── │
│ Today      │  1 · Apply this week                         │
│ Profile    │  Acme · Senior Product Manager    To apply   │
│ Targets 12 │    Best domain overlap. Next: find referral  │
│ Interview  │  Globex · Group PM, Payments      Applied    │
│            │    Meets every minimum. Next: follow up 12/3 │
│            │  4 · Deprioritize                            │
│ Feedback   │  Initech · Principal PM           Skipped    │
│ Settings   │    Pay below your floor.                     │
└────────────┴──────────────────────────────────────────────┘
```

- **First run**: drop a resume, paste one job. Within one sitting the person has a fit read and a tailored resume, with open items marked. A short direction step (what they want, hard limits) comes first and can be skipped.
- **Today**: the next actions across all targets.
- **Profile**: Folio's editor, extended with sources and review state. Unreviewed facts carry the yellow margin mark.
- **Target**: the posting, the fit read, the three gaps, the tailored resume, interview prep.
- **LinkedIn edits** (on the Profile screen): Folio's redline review. The app fills each LinkedIn form and pauses before every save; the person saves. Pause cannot be turned off in the first release **(call)**. Syncing works only when the app is open inside the Claude desktop app, on every platform; the installed window says so and offers a copy-ready list. Folio's Chrome driver is not shipped, because it needs full disk access and a Chrome developer setting **(call)**.
- **Mock interview**: five to seven questions drawn from the gaps and core requirements. The question is spoken, the answer is dictated or typed, with a two-minute guide. Feedback uses a fixed rubric: structure, specifics, evidence, length. Good answers can be saved to the story bank.
- **Feedback**: a form that shows the exact text, then opens a new GitHub issue with it. It contains the app version and what the person wrote, and never career data.

Resume output: one single-column template, text-based, built for a seven-second skim (titles, companies, dates first), as PDF and Word.

### 6.7 Design system

Folio's tokens are the base: paper and pine palette, Newsreader for prose and Schibsted Grotesk for interface, light and dark. Components are extracted into a library with a gallery page for local review: button, field, entry list, drawer, redline, tag, menu, toast, empty state, banner, stepper. Plain words everywhere; gap results read "New to you", not "Missing".

### 6.8 Structure and tests

- Features are modules (profile, targets, fit, resume, linkedin, interview, feedback). Each owns its screens, its data and its Claude tasks, so job discovery or networking can be added later as new modules.
- Each feature starts from a written spec of its behaviour; tests are written from the spec before the code.
- Everything runs locally: a stand-in for the artifact runtime (Claude calls answered from recorded fixtures, storage in memory, voice stubbed) and Folio's LinkedIn stand-in server.
- Layers of tests: model and honesty checks; Claude tasks against fixtures, including a hostile posting; components; end-to-end through the first-run flow.

### 6.9 Existing work

- `ontology/`, `queries/`, `tests/`: stay as the reference.
- The Python plugin in `plugin/careeros`: kept in the repo, not shipped **(call)**. Its skill texts are the source for the app's prompts and rules.
- `my-trial/` holds the owner's real career data and must not be published. It is excluded from the public repo.
- Fixtures, screenshots and demo data use only the fictional Jordan Rivera sample **(call)**.
- The app is named CareerOS throughout; Folio's name and history are not carried over **(call)**.

### 6.10 Marketing

Positioning: "A job search tool that won't lie for you." The story is the owner's own two days.

Drafts are written for each channel, in the owner's voice, during the build:

| Channel | Message angle | When |
|---|---|---|
| Owner's LinkedIn | The personal story; ask laid-off contacts to try it | Launch day |
| r/ClaudeAI, Claude Discord | "Built with Claude": what an artifact app can do, how it was built | Launch day |
| "Laid Off" newsletter, alumni Slacks | Personal introduction, free tool, no selling | Week 3 |
| Show HN, Product Hunt | Low expectation; the honesty rules as the angle | Week 3 or 4 |
| Repo README and site | Landing page: one screenshot, three promises, install steps | Before submission |

Job-search subreddits are skipped unless their rules, once read by the owner, allow it.

## 7. Left to the builder

- Libraries for reading PDF and Word files and for writing them.
- State management, routing, file layout inside each module.
- Prompt wording.
- Exact rubric wording and the resume template's typography.
- The order of feature work after the proofs.

## 8. Risks

- Directory review may take longer than two weeks or reject LinkedIn form-filling.
- LinkedIn's terms restrict automation, and its pages change. The app works at human pace on the person's own profile and says so.
- Artifact capabilities may differ by plan; free-plan users may get a reduced app.
- 100 users in a month depends on the owner's network more than on launch posts.
