# Accessibility consultant (Kiran Shah): review of CareerOS 2.2.0 (package.json; branch holds 2.5 work)

## Verdict
I would recommend this to a low-vision or screen reader user. 2.5 reuses an accessible-by-default system (tokens with checked contrast, one live region, inert backgrounds, a focus helper) instead of patching each new tab. I found no blocker. The open risks are a few things I could not test without real data and a handful of Minor items. This is a partial review: I could not exercise drawers, the pick list or inbox cards with data (the running server had no seed), so those were read from code.

## What works
- Drawer (app/src/ui/Drawer.tsx): role=dialog, aria-modal, labelled title, Tab trap, Escape, focus returns to the opener. AppShell.tsx:80-109 makes main and tabs `inert` while a drawer or canvas is open.
- Phone More menu (ui/TabBar.tsx, Menu.tsx): arrow/Home/End keys, aria-haspopup, aria-expanded, current page marked. I ran it at 320px: More opened, I chose Coaches, focus landed on the "Coaches" h1 (visible ring). Tab icons plus text labels; count badge is aria-hidden with a spoken note instead.
- LinkedIn pick list (network/ImportScreen.tsx): real table with caption, scope=col and row headers; narrow layout switches to a list; every checkbox is named "pick Name at Company"; already-saved rows are disabled with an "Already" word, not colour alone; 44px cell target; the count is a status region; the over-limit error is text with an icon and is tied to the disabled button via aria-describedby; focus moves to the heading on the next step.
- NextSteps (ui/NextSteps.tsx): ordered list, each "why" tied with aria-describedby, picked state in aria-pressed and in words, locked list stays focusable. Good model for async work.
- Global: one polite Announcer (ui/Announcer.tsx), 2px focus-visible outline (base.css:48), reduced-motion override (base.css:59), tokens at --text-xs 13px floor, --target 44px, contrast pairs tested (tokens.test.ts). Coach switches carry an On/Off word (ui/Switch.tsx), not only knob position.
- At 320px I saw Today, Coaches and Network reflow with no horizontal scroll and readable empty states.

## Findings
| # | Severity | Area | Finding | Evidence | Recommendation |
|---|---|---|---|---|---|
| 1 | Major (assumption: not verified with data) | Inbox cards, SC 4.1.3 | Accepting or dismissing a From Claude item has no direct announcement in the item code. It relies on moving focus to a done line and on the toast's role=status. If the focused node is removed or the toast is hidden or short-lived, a screen reader user gets silence. | features/inbox/FromClaude.tsx:234-302 (focusSoon, useToast); only `role=alert` is the error at :549; Toast.tsx:136 | Call `announce()` with the same words as the toast on Accept, Dismiss and Undo, as the coach editor does (CoachEditorScreen.tsx:210). Test with VoiceOver and NVDA. |
| 2 | Minor | Pick list, SC 4.1.3 / noise | `role=status` on the "N picked" count updates on every checkbox toggle; a person ticking 30 contacts hears 30 announcements. | ImportScreen.tsx:348 | Keep it, but consider a debounce or make only the over-limit message live. Low priority. |
| 3 | Minor | Import button, SC 4.1.2 | When nothing is picked the primary button uses aria-disabled and does nothing on press, with no spoken response. The describedby text explains it on focus, which is fine, but a press gives no feedback. | ImportScreen.tsx:353-358, `if (off) return` at :174 | Move focus or announce PICK_SOME on press when disabled. |
| 4 | Minor | Coaches list, SC 2.4.6 | Each coach appears twice in the tab order with the same name: link "Skill coach" and switch "Skill coach". Switch name lacks its purpose. | CoachesScreen.tsx:96 `title={coach.name}`; read_page at 320px showed link and switch with the same name | Name the switch "Skill coach on" or "Offer Skill coach" so the two can be told apart. |
| 5 | Minor | Reflow, SC 1.4.10 | body has `overflow-x: hidden`, which would hide any overflow rather than flag it. I saw none at 320px on three screens, but tables (JobsTable, Network views, pick list) rely on a scroll wrapper. | ui/base.css:18; `.jobs-table-wrap` | Check each wide table at 320px and 200% zoom has a keyboard-focusable scroll wrapper (tabindex=0, role=region, label). I did not verify that. |
| 6 | Minor | Phone nav, SC 2.4.1 / orientation | Chat is not in the bottom bar; it is reached by "Open conversations". Not a failure, but a screen reader user must learn that. | 320px read_page: tabs are Today, Jobs, Network, Learn, More; Coaches, Profile, Settings under More | Make sure "Open conversations" is announced as the way to Chat in onboarding copy. |
| 7 | Minor | Menu, SC 2.1.1 | Menu closes on Tab (Menu.tsx) rather than moving to the next item, and outside-click closes on mousedown only. Expected for a menu button, but touch screen reader taps on the scrim area may not close it. | Menu.tsx useEffect and onKeyDown | Add a touchstart/pointerdown listener. Assumption: not tested on a phone. |
| 8 | Idea | Design system | Count severity honestly: I found about 8 loose criteria across these; only #1 affects many people. I tend to over-count, so I ranked by who loses access, not by number of SCs. | n/a | Keep the existing tokens.test and add a CI axe pass over the 2.5 tabs. |

Top three fixes for the most people: (1) announce inbox accept/dismiss/undo (#1); (2) name the coach switch and link distinctly (#4); (3) verify horizontal-scroll wrappers on every table at 320px (#5).
Is the design system accessible by default? Yes, largely: focus, targets, contrast, motion, live region and inert overlays are in shared components, and 2.5 screens use them.

## Missing for someone like me
1. Evidence of a screen reader pass on the 2.5 tabs (no log in the repo that I looked at).
2. Exported Word and PDF for 2.5 (briefings, learning plans) with tags and document language; I did not review app/src/export for 2.5.
3. A high-zoom (200%, 400%) check recorded for drawers and the pick bar: the sticky bar (network.css:507) could take much of a short viewport at 400% zoom (assumption).

## Questions for the owner
1. Is a manual NVDA/VoiceOver pass on the 2.5 tabs part of the release gate?
2. Should briefing text that Claude writes be checked for plain-language reading level, since it is read aloud by screen readers?

## How I reviewed
Read PROTOCOL.md, tokens.css, base.css, TabBar, Menu, Drawer, NextSteps, Announcer, Switch, network ImportScreen and Views, FromClaude and CSS excerpts. Ran the already-running dev server at localhost:5188 (I did not start or stop it) in a 320x700 viewport: Today, More menu, Coaches, Network empty state. Not run: pick list, drawers, inbox cards, next-step buttons with data (no seed), exports, a real screen reader. Those are on paper.
