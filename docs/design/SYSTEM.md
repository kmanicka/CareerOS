# The CareerOS design system: Coaching room

CareerOS 2.0 is a conversation with coaches about someone's working life, often in the weeks after a layoff. The system is built for that moment: calm, warm and plain, with every claim about the person visibly tied to their own facts.

The owner approved this direction on 28 November 2026: Direction 2, Coaching room, with Ledger's per-sentence check gutter as an option ([design directions](../prd/design-directions.html), [prototype](../prd/v2-prototype.html), PRD [§6](../prd/v2.md)). It replaces Folio, the 1.x system.

- **Tokens:** [`app/src/ui/tokens.css`](../../app/src/ui/tokens.css). Contrast is tested in `tokens.test.ts`; raw colours outside it fail `npm run lint`.
- **Fonts:** [`app/src/ui/fonts.css`](../../app/src/ui/fonts.css), bundled, no font host.
- **Components:** [`app/src/ui/`](../../app/src/ui/), listed in [COMPONENTS.md](COMPONENTS.md) and shown in the gallery (`#/gallery` in `npm run dev`).

## 1. Principles

1. **Advice lands on a person.** Warm surfaces, soft type and room to breathe. Nothing urgent unless it is, nothing red unless something failed.
2. **Every claim shows its source.** A sentence about the person carries the facts it rests on. Unconfirmed facts look unconfirmed. A sentence that failed the check is shown as missing, never hidden silently.
3. **You can always tell who is talking.** Each coach has one colour, used on its avatar, its name, its replies and the cards it makes. The person's own words are blue bubbles; anything pasted is a grey quoted block.
4. **Words carry meaning, colour repeats it.** A verdict, a state or a gap kind is always written out. Colour never carries meaning on its own.
5. **One way to do a thing.** One button shape, one card shape, one chip. A new need extends a component; it doesn't fork one.
6. **Quiet by default.** No gradients, emoji or sparkle icons. No decoration that doesn't say something. Motion explains change and never performs.

## 2. Colour

Colours are named for what they mean. Every colour has a light and a dark value; the two dark blocks in `tokens.css` must match.

### Surfaces and text

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#f3f4f8` mist | `#14171f` | The page behind everything |
| `--surface` | `#ffffff` | `#1c2030` | Messages, cards, panels, the composer |
| `--sunk` | `#e8ebf3` | `#252a3b` | Tags, wells, hover fills, the segmented control track |
| `--text` | `#1d2233` | `#e7e9f1` | Body text and titles |
| `--text-2` | `#4b5267` | `#b4b9ca` | Meta lines, labels, secondary text |
| `--text-3` | `#535a70` | `#a9afc2` | Hints, helper text and timestamps. Darker than in 1.x so hints stay readable |
| `--rule` | `#dfe3ec` | `#2d3346` | Dividers that carry no meaning |
| `--rule-strong` | `#c9cfdc` | `#3b4258` | Card and button borders |
| `--control` | `#7d849a` | `#737b96` | Boundaries that identify a control (3:1) |

### Accent and coaches

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent` | `#2a5c8f` harbour | `#86b2e3` | Links, focus ring, primary buttons, the person's bubbles, confirmed facts |
| `--accent-wash` | `#e2ebf5` | `#1f3048` | Confirmed chips, the next-step panel, verdict pills |
| `--coach-career` | = accent | = accent | The Career coach: the default voice is the app's own colour |
| `--coach-skill` | `#3f6b3a` moss | `#9ccb92` | The Skill coach |
| `--coach-interview` | `#5b4a9e` iris | `#b6a8ec` | The Interview coach |
| `--coach-networking` | `#1f6a68` teal | `#7fcdc8` | The Networking coach |
| `--coach-offer` | `#8e3466` berry | `#eea0c8` | The Offer coach |

Each coach has four tokens: `--coach-<id>`, `-hover`, `-wash` and `--on-coach-<id>`. A coach colour must pass 4.5:1 as text on every surface and on its own wash, and 3:1 as a mark. A new built-in coach adds its four tokens, its rule in `ui/coach.css` and its test rows; nothing else changes. A person's own coach shows in the Career colour (#591).

### Honesty states

| Token | Light | Dark | Means |
|---|---|---|---|
| `--attention-wash` / `--attention-ink` / `--attention-bar` | apricot `#f6dcc2` / `#8a4a14` / `#d9924f` | `#4a3220` / `#f2c79c` / `#c88a4e` | **Needs you:** an unconfirmed fact, a changed line, a draft sentence waiting on a fact |
| `--problem` / `--problem-wash` | rose `#b03a48` / `#f7e1e4` | `#f08a95` / `#3d2027` | **Failed or removed:** a sentence left out, a rejected fact, an error |

Attention is always an outline or a wash, plus the word ("unconfirmed"). Problem is used only for things that failed or were removed. A Skip verdict is never red: it is neutral (`--sunk`), because a skip is not a failure of the person.

### Contrast

WCAG 2.2 AA, checked by `tokens.test.ts` in both themes:

- Text tokens (`--text`, `-2`, `-3`, `--accent`, coach colours, `--attention-ink`, `--problem`): 4.5:1 on `--bg`, `--surface` and `--sunk`.
- Text on its own fill (chips, tags, notices, filled buttons and their hover): 4.5:1.
- Control boundaries, the focus ring and coach marks: 3:1 on every surface.

## 3. Type

| Role | Face | Size / line height | Weight | Notes |
|---|---|---|---|---|
| Page title | Fraunces | `--text-3xl` 30 / 1.25 | 500 | `.type-display` |
| Card and panel title | Fraunces | `--text-xl` 20 / 1.25 | 500 | |
| Conversation title | Fraunces | `--text-lg` 17–18 / 1.25 | 500 | Truncates with an ellipsis |
| Body, messages | Figtree | `--text-md` 16 / 1.55 | 400 | The default for everything |
| Buttons, replies | Figtree | 14 | 600 | |
| Chips, status words, hints, meta, labels | Figtree | `--text-sm` 14 | 400–600 | The size for everything small |
| Kicker (card kind) | Figtree | `--text-sm` 14, sentence case | 600 | |
| Fact numbers in the gutter | Figtree | `--text-sm` 14 | 600 | Only in "Show checks" |

- **Sentence case everywhere** (#591): kickers, rail titles, menu labels and every other label are written and shown in sentence case. Nothing is set in capitals with `text-transform`.
- **The floor is 13px** (`--text-xs`), kept for rare dense dates and counts. Chips, status words and hints are never below 14px (design decision 6, #189).
- **Touch targets:** primary controls and icon buttons are 44px (`--target`). On touch screens (`pointer: coarse`), fact chips are 32px tall and menu items 44px.
- **Fraunces** is for titles only, always at SOFT 100 (set once on `html`), weight 500, letter-spacing −0.01em, `text-wrap: balance`. Never italic, never body text.
- **Figtree** is everything else, including resume lines and drafts.
- **12px is the floor.** Nothing is smaller.
- Running text stays near 65 characters (`--measure` is 760px for the column, which holds about that at 15px with message padding).

## 4. Space, shape and elevation

**Space** is a 4px grid: `--space-1` 4, `-2` 8, `-3` 12, `-4` 16, `-5` 20, `-6` 24, `-7` 32, `-8` 48. Siblings are spaced with `gap` in flex or grid, never with margins on each child. Messages are 16 apart; blocks inside a message are 10; cards pad 16–18.

**Shape:**

| Token | px | Use |
|---|---|---|
| `--r-sm` | 6 | Focus rings, small wells |
| `--r-md` | 10 | Inputs, inline notices, the left-out line |
| `--r-lg` | 14 | Composer menu, popovers |
| `--r-xl` | 18 | Message bubbles and cards |
| `--r-pill` | 999 | Buttons, replies, chips, tags, verdicts |

Coach bubbles have a 4px top-left corner (they come from the avatar); the person's bubbles have a 4px bottom-right corner.

**Elevation:** `--shadow-1` for sheets on the page (messages, cards, the composer); `--shadow-2` for popovers and menus; `--shadow-3` for the side panel and drawers when they float. Dark mode drops `--shadow-1` and relies on surface contrast.

## 5. Layout

| Width | Areas | Side panel ("canvas") |
|---|---|---|
| 1200px and up | Rail (`--rail-w` 272) · conversation · canvas (`--canvas-w` 440) | A third column, closed until opened |
| 768–1199px | Rail · conversation | Overlay from the right with a scrim |
| Under 768px | Conversation only; the rail is a drawer behind a menu button | Full-height sheet |

- The conversation and every page use one centred column, `--measure` wide, with at least 16px side padding.
- Closing the canvas returns focus to the chip or card that opened it.
- **On a phone** (under 768px): a bottom bar holds Today, Jobs, Network and Learn, each at least 44px, above the home indicator, then More, a menu of Coaches, Profile and Settings (2.5, #511). The conversations stay in the drawer behind the 44px menu button. Show checks moves into the conversation's "…" menu, the check gutter sits under each sentence, and reply buttons become one sideways row while the keyboard is open (design decision 5, #200).
- **Details** is the on-screen name for the canvas.
- Nothing scrolls sideways. Long URLs and IDs wrap (`overflow-wrap: anywhere`).
- Safe areas: fixed and floating parts add `env(safe-area-inset-*)`.

## 6. Motion

| Token | Value | Use |
|---|---|---|
| `--dur-fast` | 120ms | Hover, press |
| `--dur` | 180ms | Toggles, chips, small reveals |
| `--dur-slow` | 260ms | Panels, drawers, sheets |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` | Things entering |
| `--ease-in` | `cubic-bezier(.4,0,1,1)` | Things leaving (and exits are faster than entries) |

- **Sentences appear one at a time**, as each passes the claim check. That pacing is real, not decoration: it shows the check working.
- The working status line has a pulsing dot (1s). That is the only looping animation.
- Animate `transform` and `opacity` only.
- `prefers-reduced-motion` removes all animation and transitions; sentences then appear as they pass, without a fade.

## 7. Icons

Lucide (`lucide-react`), 1.75–2px stroke, sized 14 (inline), 16 (buttons), 20 (icon buttons). Icons are `aria-hidden`; an icon-only button has an `aria-label`. No emoji, no sparkles, no "AI" glyphs. A coach is shown by its initial in Fraunces, never a face or a robot.

## 8. The honesty visual language

These are the patterns that make the PRD's honesty promises (§9) visible. Each is a component in [COMPONENTS.md](COMPONENTS.md).

**The check mark has one meaning: "you confirmed this".** It appears only on a confirmed chip and a confirmed status. Passing the code check is said in words, on the checked line, never with a ✓ (#192).

| Pattern | Looks like | Rule |
|---|---|---|
| **Fact chip** | Pill after the sentence. Confirmed: accent wash and a check. Unconfirmed: dashed `--attention-ink` outline and the word "unconfirmed". Rejected: struck through. | Drawn by code from the record. Opens the fact in the canvas. 24px tall at least. |
| **Check gutter** (Show checks) | Each sentence becomes a row; on the right, a numbered button for each fact it rests on (1, 2, 3 within the message), drawn in the fact's real state: wash for confirmed, dashed apricot for needs your OK, struck through for rejected or removed. "general" for a sentence that rests on no fact, visual only. | Off by default, remembered per person. It changes only what is drawn. No internal IDs. |
| **Checked line** | "Checked against 4 of your facts, 1 needs your OK" at the end of every message, with no check mark | Opens the list of facts. Always shown, with the gutter on or off. |
| **Left-out line** | Rose wash, "I left out a sentence that wasn't backed by your facts" | Expands to the rule that failed, never the sentence. |
| **Who wrote it** | A quiet footer under every coach message, in `--text-3` | "Written by CareerOS from your facts" for templates; "Claude read this, then code checked it" when the message shows something Claude read. |
| **Drawn from facts as they are now** | A sentence that rests on a fact rejected or deleted since it was said moves into the left-out line, and that fact leaves "Checked against" | Never a ✓ on a fact the person has since rejected. |
| **General advice** | A sentence that rests on no fact, in `--text-2` ink | Never carries a check. Not a claim about the person. |
| **The sensitive-content line** | Replaces the keys hint under the composer while the person types about a visa, health or a patient: "What you type here is sent to Claude only if you have it read as a job or a resume. Deal-breaker answers never are." (#313: in 2.0a nothing else typed is sent) | Code decides, from a fixed word list. |
| **Pasted block** | Grey quoted block with a label, not a blue bubble | Pasted text is material, not the person's own words. |
| **Confirm this first** | Dashed apricot block in place of a draft sentence | Copy stays off until it is confirmed or left out. |
| **Deal-breakers first** | Three rows above the verdict, each with Met or Not met in words: work authorisation, location and office days, pay. Then **Sponsorship**: what the posting says ("Sponsors", "Doesn't sponsor", "The posting doesn't say") with its own words in quotes. Then **May not be needed for the job**: posting phrases such as "native English speaker", never shown as gaps | A failed deal-breaker means Skip. Years and degrees are never deal-breakers: they are gaps, tagged "Usually learned in a role" (#204). |
| **Questions for this job** | One card with every unknown deal-breaker, sponsorship first. Each question is a group named by its words, with Yes, Yes with adjustments and No (sponsorship: Yes or No) | Asked once. Answers carry over to other jobs, except Yes with adjustments, which is kept for that job only and never asked about (#204). |
| **Batch summary** | One card after every batch, a stopped one too: the jobs grouped Apply, Apply with a referral, Skip, then "Questions to answer first" and "Fit not read yet", each with its top gap or the deal-breaker that failed, its next step and Open | Drawn live, so it re-sorts as answers and reads come in. The skip line shows once, by the Skips (#205). |
| **Career break** | A row in Profile's Career breaks: the label from a fixed list ("Personal reasons" by default), the dates, and the person's note marked "Private note" | Edit, Remove with Undo. The note never reaches a resume, a draft or Claude. "Add a career break" on Things a reader may ask about opens the form (#206). |
| **Things a reader may ask about** | Short jobs, overlaps and breaks over six months, from the person's dates, with the fixed reassurance line | Shown only when the person asks, or from the tailored resume ("See them"). The coach never writes the explanation (#206). |
| **Getting started** | A short hello ("I'm the Career coach."), the privacy line, then five welcome buttons with none picked: Laid off, Still working and looking, New graduate or new to the US, Something else, It's been hard (2.5, #506) | Each is acknowledged; nothing asks where (#505). A layoff gets the First-week plan next, with Add my resume as its first step; everyone else gets the upload warning and the resume offer. After the read: Roles that fit, the credentials offer (new) (#207). |
| **Facts found** | Grouped by role, newest first, then "Licences, certifications and clearances" as their own group, then the rest. In each group, facts Claude reworded come first, with a "Reworded" marker tag and a `Redline` word diff of Claude's words against the source's | Confirm group never includes a reworded fact: it is confirmed on its own, after the person has looked at the change (#208). |
| **Jobs table** | The daily surface: home opens Jobs once a job exists. A real `<table>` named "Your jobs at a glance", in tier order, with Job (a link), Tier, Verdict, Top gap, Next step, Applied, Replied and Follow-up; a "3 facts need your OK" marker opens Details on the first fact when the read rests on unconfirmed facts (#301). Above it, up to three of Today's items as suggestion links. It scrolls sideways in its own box on a phone. Below it, paste many (up to 10 links, one at a time, with Stop), then each job's card for status, dates and tier | Adding a job leads with the link; pasting the posting is folded under "Other ways" (#209). |
| **Today** | A calm list in gentle sections: Coming up, Only you can answer these, This week's plan, Facts to look at when you can, Your jobs (each job, its verdict and one next step), then Done so far. No day counts: only "today" and "tomorrow" are named. A no is a quiet line under Your jobs, never a task | Done so far lists local counts only above zero (facts confirmed, jobs read, drafts copied, plan steps done, applied, replies, screens booked), with no streak; Hide this keeps it hidden. An optional runway month is shown back as a plain sentence. A note copied five or more days ago, for a job still to apply for, gets a follow-up under Coming up (#210). |
| **The way in, everywhere** | The same order on every screen: a contact the person added, then their own network, then an informational chat, then applying cold. Apply with a referral: "Ask who you know at Acme for a referral". Apply: "Ask who you know at Acme, then apply", without waiting long. Learning plans put "ask who they know" the week before "apply" | Today's step for an Apply job is the way in, never "Write your resume" (#211). |
| **Profile order** | The facts lead (with Licences, certifications and clearances as their own section), then Other spellings (an overview of every saved spelling), Career breaks, Your answers, Contacts, then Sources to add more. With no facts yet, Sources comes first. Adding a source leads with the file; pasting text and links are folded under "Other ways", open while something is being read | (#212) |
| **Contact** | Name, company, role, and "How you know them" from a fixed list (Worked together, Studied together, Friend or family, Met at an event, Introduced by someone, Online only, Other), plus a "Private note" with the line "Never sent to Claude, and never put in a draft." | The sentence a contact came from stays in the conversation and is no longer stored on the contact. The page only ever gives a coach a contact's id, with the saved jobs at the same company (`coachSees`, `listContacts`); code puts the name into a finished draft (#213). |
| **Wellbeing** | Fixed support lines, emergency first: your local emergency number; US and Canada 988; UK and Ireland Samaritans 116 123; Australia Lifeline 13 11 14; India Tele-MANAS 14416; findahelpline.com everywhere else. The card's button is "Close", and the lines stay one press away | A crisis gets the fixed reply and the card. Distress gets the fixed acknowledgement with one reply, "Show the support lines", never a push. Settings lists the same lines and says the phrase lists are English only. Re-check every number before each release (#214). |
| **Keyboard and listening** | Settings → Typing and listening: send with Enter or Ctrl+Enter; hear a reply when complete or as it arrives (the same until replies stream in 2.0b); Show keyboard shortcuts. In a conversation: Ctrl+/ the map, Alt+L latest message, Alt+C latest card, Alt+N/P next and previous card, Alt+M the box, Alt+R hear the latest message again | The map is the same list in both places (#215). |
| **Deleting a message** | The conversation's menu → "Delete a message…" gives each message its own Delete, with the line saying what stays (facts, jobs, contacts, plans, drafts, resumes), then Done | Undo puts the message back where it was (#215). |
| **Welcome back** | After three weeks or more away, a quiet banner: "Welcome back. Pick up where you left off?" with a link to the latest conversation and Not now | No overdue list, no counts of what was missed (#215). |
| **The sample** | "See someone like me": Jordan Rivera (a product manager), a teacher, a store manager and an ICU nurse, all made up. Each opens on a Fit read card in the 2.0 style (Verdict pill, the job's asks as rows with result tags) and a profile card | Nothing is sent to Claude or saved; every answer runs through the same checks as a real one (#216). |
| **Why not just ask Claude?** | One line on the first screen, after the hello, and in the coach's info panel: CareerOS shows where each fact came from, checks what it says, says plainly when to skip, and keeps jobs and plans in one place | Fixed copy, `WHY_CAREEROS` (#218). |
| **Upgrade notice** | On the first start of 2.0 with 1.x data: "Backed up your 1.x data, then moved it to 2.0…", with OK | Shown once. The backup is taken first and kept in the account (meta `upgrade`); without it, nothing is marked or said, and it is tried again next start (#218). |
| **Polish (#219)** | Older reply groups lock once a newer message with replies arrives (readable and focusable, not pickable). The Stop square is filled. After eight seconds on one step the status line adds "This can take a minute." The status dot pulses four beats, then rests. Every Switch says On or Off in words. `--attention-bar` is darker in light mode (#b06528). A conversation titled for what was pasted takes its jobs' names: "Acme · Senior PM", or "… and 2 more" | |
| **Skip line** | The first Skip in a conversation shows the fixed line; later ones fold it into a "Why skips aren't about you" disclosure. A Skip the employer causes says "This employer says it won't sponsor. That isn't about you." instead | Under every Skip, "I still care about [company]" leads to an informational chat (#204). |
| **Verdict** | Pill: accent wash for Apply and Apply with a referral, neutral for Skip | Always the words. Skip carries the fixed skip line. |
| **Roles that fit** | Role titles in Fraunces, each with Aim for this, Edit and the fact chips behind it, under a fixed line that they are suggestions, not a judgment | Code proposes the person's own titles from their facts, at most four (the word map went in 2.5, #506). Shown after the first read when no direction is saved. Aim for this saves the title as the role wanted (#203). |
| **Credential status** | A tag after the credential's name: Active, In progress, Lapsed, Expired, or "Status not set" in outline | Only the person sets it, so "in progress" is never shown as held (#202). |

## 9. Voice in the interface

The words follow the house style already used in 1.x copy: plain English, short sentences, second person, no jargon.

- **Buttons say what happens:** "Confirm the fact", "Draft the note", "Leave it out". Not "Submit" or "OK".
- **Status lines name the step:** "Reading the Acme posting…", never "Thinking…".
- **One coach in 2.0.** The Career coach answers everything, skills and learning plans included. There is no coach picker, no `@` and no hand-over until 2.1. The Skill coach's colours and components stay in the library for then (#201).
- **Coaches are role names:** "Career coach", never a personal name. The info panel says it is Claude following CareerOS's instructions.
- **No exclamation marks, no praise for using the app, no urgency that isn't real.**
- **Errors** say what happened and what to do, in place, with "Try again". The buttons match the advice: a link that couldn't be read offers "Try again" and "Paste the text instead", never a button that sends the person somewhere the advice didn't mention (#195).
- **When the coach can't answer**, it says so in one line and offers narrower questions as buttons, never "try rephrasing".

### Tone rule for fixed copy (#193)

Fixed labels describe the posting or the record, never the person. Gaps and flags carry a fixed reassurance line, as Skips do. These words never appear in copy the person sees: "outdated", "failure", "red flag", "record", "canvas". Aim for about grade 8: short sentences, no idioms.

`app/src/features/words.test.ts` enforces this (#310). It reads every string exported from `features/**/copy.ts` and `features/messages.ts`, and what each exported function returns, and fails on "canvas", "unconfirmed", "record", "hand-over", "handover", "way in", "cold", "outdated", "failure", "red flag" and "With sponsorship". Its short allow-list gives a reason for each exception (today only "service record", the military document's name). It also fails a `*_REASSURE` line that says what the person is or lacks.

### What does this mean? (#310)

Every card that uses a term a reader may not know has a "What does this mean?" disclosure, under its reassurance line. The terms live in one list, `GLOSSARY` in `features/messages.ts`, keyed by card type (and by draft kind for a draft's rules): Facts found, Job, Question(s) for you, Work permits, Fit read, Batch summary, Gaps across jobs, Skill map, Your words, Roles that fit, Learning plan, First-week plan, Draft message, Contact, Other spellings, Career break, and Things a reader may ask about. Each line is "Term: what it means", in the words below. A new card type adds its entry there and spreads `explainOf('<type>')` on its card.

### Glossary (PRD 2.1, Appendix E)

One word for one thing, everywhere on screen. `copy.ts` and `messages.ts` follow it.

| Say | Never | Meaning |
|---|---|---|
| Details | canvas, side panel | The panel that shows the full card, fact or page |
| Needs your OK | unconfirmed | A fact the app read that the person hasn't confirmed |
| fact | record | Something about the person, with the words it came from |
| check, checked | (for anything else) | Only the code check of a sentence against the person's facts. The deal-breaker step reads "Looking at your deal-breakers…" |
| gap | (for time off) | A requirement no fact meets |
| break | gap (for time) | Time between jobs |
| Skip | (for anything else) | Only the verdict. Other skip buttons say "Not now" |
| Usually learned in a role | needs a role to get | A gap no course closes |
| Look at other roles | Rethink my targets | The action on a gap most jobs share |
| Things a reader may ask about | Flags a recruiter will see | Dates a recruiter may ask about |
| Your words | Bridge wording, bridge terms | Wording the person saved for their new field |
| I kept this to what your facts show | I left out a sentence that wasn't backed by your facts | The line where a failed sentence was |
| Ways in | way in, cold | How to reach someone at the company |
| Will you need them to sponsor you? | With sponsorship | The sponsorship question, its own Yes or No (#204). An older stored "with sponsorship" answer reads "Yes, if they sponsor you" |
| Switch coach | Hand-over, handover | The card where a coach suggests another (2.1) |

### Pace (#343)
Quieter mode and Take a break change how much shows, never how it looks: no new colour or component. In quieter mode a coach answer shows one card and a small "More" button for the rest; Today shows one thing. On a break, Today is its heading, one plain line and "Pick up again". The Wellbeing card and the support lines are never hidden by either. Checked in light, dark and at phone width with the rest of M7.

## 10. Accessibility

What a screen reader hears, and when, is the contract in [docs/specs/accessibility.md](../specs/accessibility.md).

- WCAG 2.2 AA. Contrast is tested (section 2).
- **Targets:** 44px for primary controls (buttons, replies, the composer, rail items). Inline controls (fact chips, the checked line) are at least 24px.
- **Dashed means one thing:** a fact that needs the person's OK (the unconfirmed chip and status, and "Confirm this first"), always in `--attention-ink`. Replies, suggestions, the coach picker, empty states, editable drafts, drop zones and dividers use solid lines or a wash. `scripts/check-css.mjs` fails on any other dashed line (#191).
- **Undo lasts.** A toast with Undo has no timer: it stays until the person's next action somewhere else (a click, a tap, a key other than Tab), and a newer Undo replaces it. Plain toasts go after four seconds and wait while the pointer or focus is on them. Each Undo says where else the change can be made (#197).
- **Focus:** a 2px `--accent` ring, offset 2px, on every focusable thing, including fields, selects, text areas and the composer (which carries the ring for its text box). Never removed, and never replaced by a border change or a soft wash (#190).
- **The conversation** is a `role="log"` with `aria-live="polite"`; a status line is `role="status"`.
- **Menus** (coach picker) are `role="menu"`, opened by click or `@`, closed by Escape, arrow keys move.
- **Canvas** is a dialog when it overlays (`aria-modal`), a complementary region when it is a column. Escape closes it.
- **Switches** are `role="switch"` with `aria-checked`.
- Reduced motion is honoured (section 6). Nothing depends on hover.

## 11. Dark mode

Designed, not inverted. Surfaces step up in lightness (`--bg` → `--surface` → `--sunk`), shadows drop away, and colours are lightened to keep 4.5:1. The theme follows the system unless the person picks one in Settings (`data-theme` on the root).

## 12. Extending the system

- **A new colour** is a new token in all three blocks of `tokens.css`, plus a row in `tokens.test.ts` if it is text or a mark.
- **A new coach** adds four tokens and its test rows (section 2). Its avatar, name, replies and cards pick the colour up from a `data-coach` attribute; no component changes.
- **A new component** goes in `app/src/ui/` with its own CSS file, uses tokens only, has a gallery entry with every state, and is listed in COMPONENTS.md. A component that needs CareerOS data is a feature component, not a `ui/` one (docs/ARCHITECTURE.md).
- **A one-off value** (a size, a colour) is a sign a token is missing. Add the token, or use an existing one.

## Changes from Folio (1.x)

| Folio | Coaching room |
|---|---|
| `--paper`, `--sheet`, `--ink`, `--graphite`, `--faint` | `--bg`, `--surface`, `--text`, `--text-2`, `--text-3` |
| `--pine*` | `--accent*` |
| `--marker`, `--marker-ink`, `--marker-bar` | `--attention-wash`, `--attention-ink`, `--attention-bar` |
| `--redline`, `--redline-wash` | `--problem`, `--problem-wash` |
| `--ui`, `--serif` | `--font-ui`, `--font-display` |
| `--shadow`, `--shadow-lg` | `--shadow-2`, `--shadow-3` (and a new `--shadow-1`) |
| Newsreader for titles and prose; Schibsted Grotesk for the interface | Fraunces (soft) for titles only; Figtree for everything else |
| 14px body | 15px body |
