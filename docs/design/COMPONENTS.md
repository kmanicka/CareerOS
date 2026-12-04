# Components

The reusable components in [`app/src/ui/`](../../app/src/ui/), built on the [design system](SYSTEM.md). Each one uses tokens only, imports its own CSS file and is shown with every state in the gallery (`#/gallery` in `npm run dev`, with a light/dark toggle and a "Show checks" switch).

Rules that hold for all of them:

- **Generic.** No component knows a CareerOS type. Every word on screen, including accessible names, comes from the caller. A component that needs CareerOS data is a feature component (docs/ARCHITECTURE.md).
- **Targets.** Primary controls are 44px (`--target`); inline controls are at least 24px (`--target-min`).
- **Focus.** The 2px `--accent` ring from `base.css` is never removed.
- **Motion.** Transitions use the `--dur*` and `--ease*` tokens; `prefers-reduced-motion` removes them.
- **Class names.** 2.0 components use a `ui-` prefix so they never collide with 1.x feature styles.

## Coach scoping

`coach.css` maps a `data-coach="<id>"` attribute on any ancestor to four local properties: `--coach`, `--coach-hover`, `--coach-wash` and `--on-coach`. With no attribute, the Career coach (the accent) applies. Everything that shows a coach colour reads only these: the avatar, the message name, quick replies, suggestions, the status dot, confirmed fact chips, the checked line's check, the next-step panel, the card top rule, checklist boxes, the composer's Send button and the `primary` Button. `CoachMessage`, `Card`, `Avatar` and `Divider` take a `coach` prop that sets the attribute for you.

A test in `components.test.tsx` checks that every `--coach-<id>` in `tokens.css` has its rule in `coach.css`.

## Actions

| Component | For | Props | States | Accessibility |
|---|---|---|---|---|
| `Button` | Every action | Button attributes; `variant` `primary` \| `ghost` \| `danger`; `size` `lg` \| `sm`; `ref` | default, hover, disabled; `primary` follows the coach scope | A real `<button type="button">`. Pill, 40px; `lg` 44px for the main action; `sm` 32px for inline row actions only. |
| `IconButton` | An action shown as an icon | Button attributes; `aria-label` required | default, hover, disabled | 44px hit area. The icon is `aria-hidden`. |
| `Tag` | A short label | `tone` neutral \| `marker` \| `new` \| `del` \| `outline` \| `coach` | one per tone | Words carry the meaning; the tone repeats it. `outline` marks a must-have; `coach` is tinted by the coach in scope. |
| `Menu`, `MenuItem`, `MenuLabel`, `MenuRule` | A popup list of actions | `label`, `name`, `place`, `disabled`; item `onSelect`, `danger` | closed, open; an icon-only trigger | `role="menu"`, arrow keys, Home/End, Escape returns focus to the trigger. With `name` the trigger is a 44px icon button (`label` is the icon) named `name`. |

## Forms

| Component | For | Props | States | Accessibility |
|---|---|---|---|---|
| `Field`, `TextArea`, `Select` | Text and choices | `label`, `value`, `onChange`, `hint`, `max`, `modified`, `onRevert` | empty, filled, edited (margin mark), over the limit | Visible `<label>`; the hint is `aria-describedby`. 44px tall. |
| `Check` | One yes/no choice | `label`, `checked`, `onChange` | on, off | A real checkbox with its label. |
| `Switch` | A setting that applies at once | `title`, `desc`, `checked`, `onChange`, `onWord`, `offWord` | on, off | `role="switch"` on a checkbox. The state is also in words (On, Off), `aria-hidden` since the switch says it (#219). |
| `Spellings` | Other spellings of one name (name aliases, PRD 6.5): a transliteration, an abbreviation, a former name | `title`, `items`, `hint`, `fieldLabel`, `addLabel`, `removeLabel(item)`, `onAdd(text)` (null or why not), `onRemove`, children | empty, with spellings, refused (the reason replaces the hint) | A `role="group"` named by `title`. Each spelling is a pill with its own Remove button named for it (44px on touch). Enter in the box adds. A refusal is also said by a `role="alert"`. Profile uses it for a role's organization, a school, a credential and a skill; saved spellings count as the name in the name check, never as evidence for a figure. |
| `Segmented` | One choice among a few, such as a filter | `label`, `options {id,label}[]`, `value`, `onChange` | one pressed | A `role="group"` of buttons with `aria-pressed`. |
| `ChoicePills` | One choice in a form, such as a contact's warmth (2.5, #524) or what happened in the network log (#525); Segmented stays for filters | `legend`, `options {id,label}[]`, `value` ('' for none yet), `onChange`, `error` | none picked, one picked, focused, a problem (the field problem line under the pills, each radio `aria-invalid` and described by it) | A `fieldset` with its `legend`, of real radio buttons drawn as 44px pills; the focus ring is on the pill. |

## Conversation

| Component | For | Props | States | Accessibility |
|---|---|---|---|---|
| `Avatar` | A coach's initial | `initial`, `coach`, `size` sm \| md \| lg, `label` | per coach | Decorative (`aria-hidden`) unless given a `label`, for when no name is shown beside it. |
| `CoachMessage` | A coach's turn | `coach`, `name`, `initial`, `onInfo`, `infoLabel`, `source`, children | with or without the info button | The name is text; the info button needs `infoLabel`. `source` is the quiet footer saying who wrote it ("Written by CareerOS from your facts" or "Claude read this, then code checked it"). An `article` named by its coach. Put it in a `role="log"` conversation. |
| `Bubble` | Text inside a coach message | children | | 4px top-left corner, from the avatar. |
| `UserMessage` | The person's own words | children | | Accent bubble on the right, 4px bottom-right corner. |
| `PastedBlock` | Pasted text or a link | `label`, `mono`, children | text, link (mono) | A grey quoted block, never a bubble: pasted material is not the person's own words. Long URLs wrap. |
| `FileMessage` | A file the person added | `name`, `size` | | File icon is `aria-hidden`. |
| `Sentence` | One checked sentence | children, `facts` (chips), `gutter` (`FactNumber`s or a word), `general` | inline; a row with a gutter when an ancestor has `data-checks="on"`; general (quieter ink, no check) | The gutter is `display: none` when off, so screen readers meet it only when it is shown. A general sentence's gutter word is `aria-hidden`. Place sentences side by side; CSS adds the space. |
| `FactNumber` | A fact's number in the gutter | `n`, `state`, `name`, `onOpen` | confirmed (wash), unconfirmed (dashed attention), rejected (struck through) | A button at least 24px, named for the fact and its state. Numbered within one message. |
| `FactChip` | A fact a sentence rests on | `state` confirmed \| unconfirmed \| rejected, `label`, `word`, `name`, `onOpen` | confirmed (coach wash, check), unconfirmed (dashed attention outline + word), rejected (struck through + word) | A button whose `name` says the fact, its state and what pressing does. At least 24px. Long labels wrap inside the pill. |
| `FactStatus` | A fact's state as a label, in a list of facts | `state` confirmed \| unconfirmed, children (the word) | confirmed (coach colour, check), unconfirmed (dashed attention outline) | Not a control. The word carries the state; the check is `aria-hidden`. Used by the Facts found card and Profile. |
| `CheckedLine` | "Checked against N of your facts, M needs your OK" | children, `onOpen` | | A button, at least 24px. No check mark. |
| `LeftOutLine` | A sentence was left out | `summary`, children | closed, open | `<details>`/`<summary>`: keyboard and screen readers get it for free. Shows the rule, never the sentence. |
| `StatusLine` | What a coach is doing now | children (the step), `onStop`, `stopLabel`, `slowHint` | working, working with Stop | The step text is `role="status"`; Stop sits outside it. The dot pulses four beats, then rests; reduced motion stops it. `slowHint` appears after eight seconds on one step. |
| `QuickReplies` | Suggested answers under a message | `label`, `options {id,label,primary}[]`, `onPick`, `picked`, `stale` | open; locked after a pick, or when `stale` (a newer message with replies has come) | A `role="group"`. After a pick every reply has `aria-pressed` (true on the chosen one) and `aria-disabled`, and stays focusable so focus is not lost. `label` is the question the group answers, not "Replies". |
| `NextSteps` | The end of a coach turn written by Claude: 1 to 5 steps, each a button with its one-line why (#516, design agent-turn) | `title`, `steps {id,label,why?}[]`, `onPick`, `picked`, `stale`, `pickedWords` | open, the first step filled; locked after a pick, or when `stale` (a newer message has come); narrow (under 560 px of its own width), each why drops under a full-width button | A `section` named by its heading ("Next steps") holding an ordered list. Each button is described by its why. Locked, every button keeps `aria-pressed` and `aria-disabled` and stays focusable; the chosen one's why starts with `pickedWords`. The labels are code's, never Claude's. |
| `Suggestions` | Suggested messages above the composer | `label`, `items {id,label}[]`, `onPick` | | Pills filled with the coach wash in a `role="group"`, 44px. Renders nothing when empty. |
| `Divider` | A change in the conversation, such as a coach joining | `coach`, children | | A paragraph with rules either side, in the coach's colour. |
| `Note` | A small system note, such as a date | children | | Centred pill. |
| `Composer` | Where the person writes | `label`, `value`, `onChange`, `onSend`, `placeholder`, `busy`, `onStop`, `sendLabel`, `stopLabel`, `onAttach`, `attachLabel`, `picker`, `hint`, `onMention`, `sendWith` enter \| ctrl-enter, `ref` | idle, typing, busy (Stop instead of Send) | Visually hidden label. Enter sends, Shift+Enter adds a line (IME composition is left alone). `@` as the first character calls `onMention` instead of being typed. The hint is `aria-describedby`. Grows to 160px, then scrolls. |
| `CoachPicker` | Who the next message goes to | `label`, `coaches {id,name,initial,note,disabled}[]`, `value`, `onChange`, `open`, `onOpenChange`, `place` | closed, open; disabled coaches with a note | Button with `aria-haspopup="menu"` and `aria-expanded`; the list is `role="menu"` of `menuitemradio`. Arrow keys, Home/End move; Escape closes and refocuses the button; Tab closes. Disabled coaches are `aria-disabled` and stay readable. |

## Cards

| Component | For | Props | States | Accessibility |
|---|---|---|---|---|
| `Card` | Every structured result | `kind`, `title`, `titleAs` h2 \| h3 \| h4, `coach`, `actions`, `reassure`, `explain`, `explainLabel`, children | default; a 3px top rule in the coach colour inside any coach but the default | The title is a real heading (h3 by default) in Fraunces. A `role="group"` named by its heading: the title, or the kind when there is no title, so every card has one. `reassure` is a fixed line about the posting or record, never the person. `explain` sits behind a "What does this mean?" disclosure. In a conversation, a card gets both from `explainOf(<card type>)` (`features/chat/glossary.tsx`), which lists that type's terms from `GLOSSARY` in `features/messages.ts`; a type with no entry shows no disclosure (#310). Action buttons need names that are unique on the page, such as "Open the fit read for Acme" (#199). |
| `Actions` | A row of buttons | children | | Wraps on a narrow screen. |
| `Rows`, `Row` | Label and trailing pairs (requirements, deal-breakers, gaps) | `Rows` `label`; `Row` `label`, `trailing`, children (a sub line) | | `role="list"` / `listitem`. |
| `Verdict` | The fit verdict | `tone` positive \| neutral, children | Apply (accent wash), Skip (neutral) | Always words. Never red: a skip is not a failure. |
| `Outcome` | Met / Not met | `met`, children | met (check, accent), not met (dash, text) | The icon is `aria-hidden`; the caller's words carry it. |
| `NextStep` | The one next step | `lead`, `actions`, children | | Wash panel in the coach colour; the lead is bold. |
| `Aside` | A quiet line, such as the fixed skip line | children | | |
| `Checklist` | A plan with steps to tick | `items {id,label,checked,action,meanwhile}[]`, `onChange`, `label` | unchecked, checked; controlled or not | Real checkboxes with `<label>`s; ids are unique per list. |
| `Letter`, `Fill` | A draft message, and a blank in it | `editable`, `label`, `onInput`, `ref`, children | read-only, editable | When editable: `contenteditable`, `role="textbox"`, `aria-multiline`, named by `label`, with a 1px `--control` outline that turns into the 2px focus ring. |
| `RuleList` | The rules a draft meets | `items {state ok \| waiting, text}[]`, `label` | ok (check), waiting (dash, attention ink) | The words carry the state; the icon repeats it. |
| `ConfirmFirst` | A draft sentence waiting on an unconfirmed fact | `title`, `actions`, children | | Dashed attention block with the caller's words and actions. |

The **Pitch card** (`features/chat/PitchCard.tsx`, #337) is built from these, as a draft is: `Card` (kind "Your pitch", title "“Tell me about yourself”" or "…, for <role> at <company>"), a `Letter` with the pitch's sentences, a `ConfirmFirst` for each sentence on a fact not yet confirmed, a `RuleList` (120 words, every sentence on a confirmed fact, or the edit's problem) and the Checked line. Actions: Copy (primary, `aria-disabled` while a sentence waits or the edit breaks a rule), Open (the pitch at `--text-lg` in the side panel, to read aloud) and Edit. Design 32 (#220) may restyle it; it adds no new component.

## Layout and navigation

| Component | For | Props | States | Accessibility |
|---|---|---|---|---|
| `AppShell` | The 2.0 frame: rail, main, canvas | `rail`, `railLabel`, `menuLabel`, `header`, `canvas`, `mainAs`, children | wide (≥1200: canvas column), medium (768–1199: canvas overlay), narrow (<768: rail drawer, canvas sheet) | The layout follows the shell's own width (`data-layout`). Narrow: a menu button with `aria-expanded` opens the rail as a modal dialog; Escape or the scrim closes it and focus returns to the button; picking a `RailItem` closes it; a closed rail is `inert`. Safe-area insets on the rail, bar and main. |
| `Canvas` | The side panel | `title`, `closeLabel`, `onClose`, children | column (inside a wide `AppShell`), overlay (anywhere else) | Column: a complementary region; Escape closes when focus is inside. Overlay: `role="dialog"` with `aria-modal`, a scrim, Tab kept inside, Escape closes. Opening moves focus to its title; closing returns focus to the opener. |
| `KeyboardMap` | The keyboard shortcuts | `title`, `items {keys[],does}[]`, `closeLabel`, `onClose` | open | A modal `Drawer` dialog; Escape closes and focus returns to the opener. Keys are `<kbd>`. Opened with Ctrl+/ (Cmd+/) in a conversation, and from Settings (#215). |
| `TabBar` | The phone's bottom bar | `label`, `tabs {id,label,href,icon,current}[]` | current page marked | A `nav` named by `label`; each tab a link with `aria-current="page"` when shown, at least 44px. `AppShell` shows it only when narrow (`tabs` prop). |
| `RailSection`, `RailItem` | Groups and entries in the rail | section `title`; item `icon`, `title`, `sub`, `trailing`, `current`, `href`, `disabled`, `menu`, `onClick` | default, hover, current, disabled; with a trailing count; with a menu beside it | 44px. With `href` a link (an address), otherwise a button. The current one has `aria-current="page"`. `disabled` sets `aria-disabled` and makes a press do nothing, so it stays readable and focusable. |
| `PageHeader` | A page's title and lede | `title`, `lede`, `actions`, `titleAs` h1 \| h2 | | A Fraunces h1 by default. |

## From 1.x, on the new tokens

| Component | Use |
|---|---|
| `Entry`, `EntryList` | A list of records with actions. A credential row carries its status as a `Tag`: Active (`new`), In progress (neutral), Lapsed or Expired (`del`), and "Status not set" (`outline`) until the person picks one, so in progress is never read as held (#202). |
| `Empty` | An empty state with a title and one next step. |
| `Drawer` | A panel that slides over the page (a modal dialog). |
| `Redline` | A changed line, with insertions and deletions. Added and removed words carry hidden "[added: …]" and "[removed: …]" for screen readers (`addedLabel`, `removedLabel`). |
| `Banner` | An in-page notice (`role="note"`, or `alert` for an error). |
| `Stepper` | Progress through numbered steps. |
| `ToastHost`, `useToast` | A short message that goes away. A plain one after four seconds; one with an action (Undo) only at the person's next action elsewhere. A newer Undo replaces an older one. |
| `Announcer`, `announce` | Polite screen reader announcements. |

## Extending

- **A new variant or a new component?** If the need has the same job and the same structure (another tone of tag, another button size), add a variant to the existing component. If it has a different job or a different structure, it is a new component. Don't fork a component to change its look.
- **A new coach** adds its four tokens in all three blocks of `tokens.css`, its contrast rows in `tokens.test.ts`, and one `[data-coach='<id>']` rule in `coach.css`. No component changes.
- **A new component** goes in `app/src/ui/` with its own CSS file (or in the file of its family), uses tokens only, takes every word from its caller, is exported from `ui/index.ts` (order matters: it is the order of the CSS), gets a gallery entry with every state, tests for its behaviour, and a row here.
- **Feature-specific cards** (the fit read, the facts card, the first-week plan) are built in their feature from `Card`, `Rows`, `Verdict`, `Outcome`, `NextStep`, `FactChip` and the rest. They live in `features/<name>/`, because they know CareerOS data; they do not go in `ui/`.
