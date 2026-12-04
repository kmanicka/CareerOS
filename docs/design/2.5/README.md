# CareerOS 2.5 design mockups

Design boards for [PRD 2.5](../../prd/v2.5.md), tracked in #500. Each board is a static HTML page built on the real tokens and component CSS in `app/src/ui/`, so it renders the way the app does. Each board's last section lists the new components and patterns it adds, for `docs/design/COMPONENTS.md`.

They are references for the implementation issues in milestones M14 to M20, not app code.

| Board | Issue | Screens |
|---|---|---|
| [nav.html](nav.html) | #491 | The 2.5 tab set, the From Claude count, phone More, Feedback in Settings |
| [agent-turn.html](agent-turn.html) | #492 | Next steps, working status, the limit, Do this in Claude chat, the fallback with its reason |
| [inbox.html](inbox.html) | #493 | From Claude on Today, Accept and Dismiss, briefings, missed briefings, Take a break |
| [coaches.html](coaches.html) | #494 | The Coaches list and a coach's page |
| [coach-editor.html](coach-editor.html) | #495 | Templates, the editor, Reset to default, scheduling |
| [network.html](network.html) | #496 | Network views, the contact page, logging an interaction, This week |
| [network-import.html](network-import.html) | #497 | Events and communities, the LinkedIn connections import |
| [learn.html](learn.html) | #498 | What to learn next, paths, the learning log, proposed facts |
| [us-tech.html](us-tech.html) | #499 | The US-only note, tech sample people, total compensation, welcome moods |

Screenshots are in `png/`, one each for light, dark and phone (390 px). Regenerate them from the repo root with:

```
node docs/design/2.5/shoot.mjs [board ...]
```

## Design decisions

These came up while building the boards. The owner chose the recommended option for each (#591).

1. **Sentence case for labels.** Decided: sentence case. Card kickers, rail titles, menu labels and the confirm-first title are no longer set in capitals (`SYSTEM.md` section 3).
2. **Coach colours.** Decided: the Interview (iris), Networking (teal) and Offer (berry) coaches have their own four tokens in both themes, with contrast tests (`SYSTEM.md` section 2). A person's own coach shows in the Career colour.
3. **Times.** Decided: US 12-hour times, such as "9:00 AM". The stored value stays 24-hour ("09:00"), and the schedule request to Claude says "9:00 AM".
4. **Two new reason messages** for the fallback: `not_granted` ("you haven't allowed this page to use Claude") and signed out ("you're not signed in to Claude"). Decided: kept as built.
5. **Events are a fifth view** in the Network view switch, and an event's step reads "Open the event". Decided: kept as built.
6. **No day counts.** The briefing writes a date ("your note went on Nov 24"), not "after 8 days", to keep the Today rule. Decided: kept as built.
7. **Checkbox text.** Decided: the Check component's text is now 14 px (`--text-sm`), the size for everything small, instead of 13.5 px.
