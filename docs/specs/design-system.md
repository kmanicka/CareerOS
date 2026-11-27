# Design system

CareerOS shares its visual language with Folio: warm grey paper, a single pine green, a yellow marker for "changed", a red pen for "removed". Serif for words people read and write, grotesk for the interface. Quiet, dense, ruled lines instead of boxes. Everything lives in `src/ui/`; feature screens use these components and nothing else.

## Tokens (`src/ui/tokens.css`)
Names and values are Folio's. Light values on `:root`; dark under `@media (prefers-color-scheme: dark)` guarded by `:root:not([data-theme="light"])`, and again under `:root[data-theme="dark"]`. `body` has an explicit background.

| Token | Light | Use |
|---|---|---|
| `--paper` | #f2f3f1 | page background |
| `--sheet` | #ffffff | surfaces, inputs, drawer |
| `--sunk` | #ebedea | hover, banner, recessed |
| `--ink` | #1b2421 | text |
| `--graphite` | #5d6763 | secondary text |
| `--faint` | #8d9692 | placeholders and decoration only; never text a person must read (hints and quiet links use `--graphite`) |
| `--rule` / `--rule-strong` | #e1e4e1 / #cfd4d0 | hairlines / input borders |
| `--pine`, `--pine-hover`, `--pine-wash`, `--on-pine` | #1f6f5c, #185b4b, #e3f0eb, #fff | the one accent: actions, focus, "new" |
| `--marker`, `--marker-ink`, `--marker-bar` | #f6e7a8, #7a5d0c, #e0bf3e | "changed or worth a look": margin mark, inserted words |
| `--redline`, `--redline-wash` | #b5432f, #f8e4df | removed, errors |
| `--shadow`, `--shadow-lg` | neutral black alpha | menus, drawer only |
| `--ui` | Schibsted Grotesk | interface |
| `--serif` | Newsreader | titles, prose, entries |
| `--r-sm` / `--r-md` / `--r-lg` | 6 / 10 / 14 px | radii |

Fonts load from the Google Fonts stylesheet (added by the artifact build; `index.html` for local dev). No font files are bundled.

## Type scale
- Interface: 14px / 1.5 `--ui`. Labels 12.5px, hints and meta 12px, tags 11.5px.
- Page title (topbar) 15px, weight 600.
- Entry title 18px serif, weight 500. Change title 16px serif.
- Prose and redlines: serif 15 to 16.5px, line height 1.55.
- Display name 34px serif, weight 450.

## Spacing
4px base. Field gap 5px; stack gap 20px; grid gap 18 by 20px; entry row padding 16px; drawer padding 24px. Page gutter 40px on desktop, 16px at 375px wide. No horizontal page scroll at 375px.

## Components
`Button` (primary, ghost, danger, size lg), `Field`, `TextArea`, `Select`, `Check`, `Switch`, `EntryList` and `Entry`, `Tag` (default marker, new, del), `Redline`, `Drawer`, `Menu`, `Toast` and `useToast`, `Empty`, `Banner`, `Stepper`, `wordDiff`.

- The margin mark (`.marked`) is a 3px marker-coloured bar in the left margin. It flags anything changed and not yet confirmed. It is the only decoration used for state.
- `Redline` renders `<del>` (red, struck) and `<ins>` (marker highlight) as React elements.
- `Drawer`: Escape closes, focus is trapped inside, focus returns to the opener on close.
- `Menu`: Escape closes and returns focus to the trigger; arrow keys move between items.
- `Stepper`: a quiet numbered row. Current step in `--ink`, done steps with a small check, upcoming in `--faint`. No progress bar, no fills.
- `Toast`: `useToast().show(message)`; one `<ToastHost />` rendered once in `App`.

## Gallery
`#/gallery` renders every component in every state, with a light/dark toggle that sets `data-theme` on `<html>`.

## Anti-patterns (banned)
- Gradients, anywhere.
- Emoji, anywhere. Icons come from `lucide-react`, thin stroke.
- Sparkle, wand or "magic" icons for AI.
- Score rings, gauges or dials.
- Percentages as a fit score. Fit is said in words.
- Chat bubbles as a main surface.
- Glassmorphism: blur, frosted panels, translucent cards.
- Coloured drop shadows. Shadows are neutral and used only on floating things.
- Centered hero layouts with pill badges.
- Copy that sells. Copy is plain words, written the way a careful colleague would say it.
- Setting markup from strings (`dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`).
- Layout helpers `.row-start`, `.row-end`, `.stack-tight` and `.head-block` are defined once in `base.css` for every screen. Borders use `--rule`. `.btn` is never underlined, also on a link. A field's hint is tied to its input with `aria-describedby`.

- Toast: a message for four seconds, or ten with an action button such as Undo; it waits while hovered or focused. Messages go when their host unmounts. Entry: an optional `aside` shows under the row whether or not the body is open.
