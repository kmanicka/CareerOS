import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// WCAG 2.2 AA for the colour tokens (#66): text 4.5:1 (1.4.3), control boundaries and focus 3:1 (1.4.11).
const css = readFileSync(join(__dirname, 'tokens.css'), 'utf8')

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector)
  if (start < 0) throw new Error(`no ${selector} in tokens.css`)
  const open = css.indexOf('{', start)
  const body = css.slice(open + 1, css.indexOf('}', open))
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1], m[2].toLowerCase()])
  )
}

const themes = {
  light: block(':root {'),
  dark: block(":root[data-theme='dark'] {"),
  'dark (system)': block(":root:not([data-theme='light']) {")
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const SURFACES = ['bg', 'surface', 'sunk']
const TEXT = [
  'text',
  'text-2',
  'text-3',
  'accent',
  'coach-career',
  'coach-skill',
  'coach-interview',
  'coach-networking',
  'coach-offer',
  'attention-ink',
  'problem'
]
/** Text on its own fill: tags, chips, notices and filled buttons (including their hover fill). */
const TEXT_ON_FILL: [string, string][] = [
  ['text-2', 'sunk'],
  ['text-3', 'sunk'],
  ['attention-ink', 'attention-wash'],
  ['accent', 'accent-wash'],
  ['coach-career', 'coach-career-wash'],
  ['coach-skill', 'coach-skill-wash'],
  ['coach-interview', 'coach-interview-wash'],
  ['coach-networking', 'coach-networking-wash'],
  ['coach-offer', 'coach-offer-wash'],
  ['problem', 'problem-wash'],
  ['on-accent', 'accent'],
  ['on-accent', 'accent-hover'],
  ['on-coach-career', 'coach-career'],
  ['on-coach-career', 'coach-career-hover'],
  ['on-coach-skill', 'coach-skill'],
  ['on-coach-skill', 'coach-skill-hover'],
  ['on-coach-interview', 'coach-interview'],
  ['on-coach-interview', 'coach-interview-hover'],
  ['on-coach-networking', 'coach-networking'],
  ['on-coach-networking', 'coach-networking-hover'],
  ['on-coach-offer', 'coach-offer'],
  ['on-coach-offer', 'coach-offer-hover']
]
/** Boundaries that identify a control (inputs, the switch track, the select chevron), the focus ring and coach marks. */
const NON_TEXT = [
  'control',
  'accent',
  'coach-skill',
  'coach-interview',
  'coach-networking',
  'coach-offer',
  'attention-ink'
]

const pairs: [string, string, number][] = [
  ...TEXT.flatMap((fg) => SURFACES.map((bg): [string, string, number] => [fg, bg, 4.5])),
  ...TEXT_ON_FILL.map(([fg, bg]): [string, string, number] => [fg, bg, 4.5]),
  ...NON_TEXT.flatMap((fg) => SURFACES.map((bg): [string, string, number] => [fg, bg, 3]))
]

describe('colour tokens', () => {
  it('the Career coach is the accent, so the default voice and the app agree', () => {
    for (const t of Object.values(themes)) {
      expect(t['coach-career']).toBe(t.accent)
      expect(t['coach-career-wash']).toBe(t['accent-wash'])
    }
  })

  it('every colour token has a value in the light and the dark theme', () => {
    expect(Object.keys(themes.dark).sort()).toEqual(Object.keys(themes.light).sort())
  })

  it('the system dark theme and the chosen dark theme are the same', () => {
    expect(themes['dark (system)']).toEqual(themes.dark)
  })

  for (const [name, tokens] of Object.entries(themes)) {
    describe(name, () => {
      it.each(pairs)('--%s on --%s is at least %s:1', (fg, bg, min) => {
        expect(tokens[fg], `--${fg}`).toBeDefined()
        expect(tokens[bg], `--${bg}`).toBeDefined()
        expect(ratio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(min)
      })
    })
  }

  it('the select chevron is the light --control, which passes 3:1 on --surface in both themes', () => {
    const select = readFileSync(join(__dirname, 'Select.css'), 'utf8')
    const chevron = `#${/stroke='%23([0-9a-f]{6})'/i.exec(select)?.[1]}`
    expect(chevron).toBe(themes.light.control)
    expect(ratio(chevron, themes.light.surface)).toBeGreaterThanOrEqual(3)
    expect(ratio(chevron, themes.dark.surface)).toBeGreaterThanOrEqual(3)
  })
})
