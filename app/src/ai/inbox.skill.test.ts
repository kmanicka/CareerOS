// The CareerOS skill's coach mode (#535) writes the inbox from the host chat, following the plugin's inbox.md. Its
// examples must pass the app's own checks on the way in, whole and with every sentence kept, and the kinds and limits
// it names must be the app's. Drift between the two fails here, not in a person's chat.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { InboxItemSchema } from '../model/schemas'
import {
  CODE_STEPS,
  CONTACT_STEPS,
  DUE_KINDS,
  EVENT_KINDS,
  MAX_NEXT_STEPS,
  MAX_PROMPT,
  NEXT_ACTION_NAMES,
  type Contact,
  type LearningPath
} from '../model/types'
import { INBOX_LIMITS, NETWORK_LIMITS } from '../runtime/limits'
import { AT, aRecord, aTarget } from '../test/builders'
import { checkInbox } from './inbox'

const skill = join(__dirname, '../../../plugin/careeros/skills/careeros')
const md = readFileSync(join(skill, 'inbox.md'), 'utf8')
const block = md.match(/<!-- inbox-examples:start -->\s*```json\n([\s\S]*?)\n```\s*<!-- inbox-examples:end -->/)
const examples = JSON.parse(block?.[1] ?? '[]') as { id: string; kind: string }[]

// The person inbox.md's examples assume.
const ctx = {
  records: [aRecord('position', { id: 'rec_oncall', organization: 'Northwind', title: 'On-call lead, payments' })],
  contacts: [{ id: 'contact_priya', name: 'Priya Shah', company: 'Stripe', addedAt: AT, updatedAt: AT } as Contact],
  targets: [aTarget({ id: 'tgt_stripe', company: 'Stripe', role: 'Senior Backend Engineer' })],
  paths: [{ id: 'path_systems' } as LearningPath],
  now: new Date('2026-12-04T10:00:00Z')
}

describe('the skill’s inbox examples', () => {
  it('give one example of every kind', () => {
    expect(block).not.toBeNull()
    expect(examples.map((e) => e.kind).sort()).toEqual(['briefing', 'contactStep', 'event', 'job', 'note', 'resource'])
  })

  it.each(examples.map((e) => [e.kind, e] as const))('a %s fits the strict schema', (_, item) => {
    expect(InboxItemSchema.safeParse(item).error).toBeUndefined()
  })

  it('all show, with no item and no sentence left out', () => {
    const out = checkInbox(examples, ctx)
    expect(out.dropped).toEqual([])
    expect(out.items).toHaveLength(examples.length)
    for (const item of out.items) expect({ id: item.id, leftOut: item.leftOut }).toEqual({ id: item.id, leftOut: [] })
    // A sentence about the person keeps the fact it marks; the briefing keeps its rows, steps and found items.
    expect(out.items.find((i) => i.kind === 'note')).toMatchObject({ text: [{ facts: ['rec_oncall'] }, { facts: [] }] })
    const briefing = out.items.find((i) => i.kind === 'briefing')
    // Due is code's (#541): the example writes none, and this person's saved job has no day.
    expect(briefing).toMatchObject({ due: [], found: expect.any(Array) })
    expect(briefing?.kind === 'briefing' && [briefing.next.length, briefing.found.length]).toEqual([2, 2])
    for (const kind of ['job', 'contactStep', 'resource'])
      expect(out.items.find((i) => i.kind === kind)).toHaveProperty('why')
  })
})

describe('what inbox.md says matches the app', () => {
  const named = (v: string) => md.includes('`' + v + '`')

  it('names every value of each fixed list, and every step kind Claude may pick but none code keeps', () => {
    for (const v of [...CONTACT_STEPS, ...EVENT_KINDS, ...DUE_KINDS]) expect(named(v), v).toBe(true)
    for (const a of NEXT_ACTION_NAMES) expect(named(a), a).toBe(!CODE_STEPS.includes(a))
  })

  it('gives the app’s limits', () => {
    const rows: [string, number][] = [
      ['`id`', INBOX_LIMITS.id],
      ['`company`, `role`, `title`', INBOX_LIMITS.title],
      ['`location`, `place`', INBOX_LIMITS.place],
      ['`name`', NETWORK_LIMITS.eventName],
      ['`says`', INBOX_LIMITS.says],
      ['`why`', INBOX_LIMITS.why],
      ['`text`, `since`', INBOX_LIMITS.text],
      ['`link`', INBOX_LIMITS.link],
      ['`prompt`', MAX_PROMPT],
      ['`due`', INBOX_LIMITS.rows],
      ['`next`', MAX_NEXT_STEPS],
      ['`found`', INBOX_LIMITS.found],
      ['a whole item', INBOX_LIMITS.itemBytes]
    ]
    for (const [field, n] of rows) expect(md, field).toContain(`| ${field} | ${n} `)
    expect(md).toContain(`an event's \`place\` ${NETWORK_LIMITS.eventHost}`)
    expect(md).toContain("a step's `why` 200")
  })
})
