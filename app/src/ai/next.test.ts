// suggestNext (#516): the fixed kinds, and code keeping only the steps whose record the person has.
import { describe, expect, it } from 'vitest'
import { CODE_STEPS, NEXT_ACTION_NAMES, NEXT_ACTIONS } from '../model/types'
import { RESUME_RECORDS, TARGET } from '../test/fixtures/resumeFixtures'
import { keptSteps, nextInput, nextTool } from './next'

const ctx = { targets: [TARGET], records: RESUME_RECORDS }
const why = 'Because.'

describe('the steps code keeps', () => {
  it('a job step naming a saved job stays; one naming a job the person doesn’t have is dropped', () => {
    expect(
      keptSteps(ctx, [
        { action: 'readFit', target: TARGET.id, why },
        { action: 'openJob', target: 'tgt_made_up', why },
        { action: 'draftFollowUp', why }
      ])
    ).toEqual([{ action: 'readFit', target: TARGET.id, why }])
  })

  it('confirmFact names only a fact still waiting for the OK: never a confirmed, rejected or missing one', () => {
    const steps = ['rec_ach_pricing', 'rec_skill_sql', 'rec_rejected', 'rec_nope'].map((target) => ({
      action: 'confirmFact' as const,
      target,
      why
    }))
    expect(keptSteps(ctx, steps).map((s) => s.target)).toEqual(['rec_ach_pricing'])
  })

  it('a step with no record drops an id Claude gave it, and the same step twice is kept once', () => {
    expect(
      keptSteps(ctx, [
        { action: 'rolesFit', target: TARGET.id, why },
        { action: 'rolesFit', why: 'Again.' },
        { action: 'readFit', target: TARGET.id, why },
        { action: 'readFit', target: TARGET.id, why: 'Again.' }
      ])
    ).toEqual([
      { action: 'rolesFit', why },
      { action: 'readFit', target: TARGET.id, why }
    ])
  })

  it('takes 1 to 5 steps of a known kind, with a why', () => {
    const step = { action: 'rolesFit', why }
    expect(nextInput.safeParse({ steps: [] }).success).toBe(false)
    expect(nextInput.safeParse({ steps: Array.from({ length: 6 }, () => step) }).success).toBe(false)
    expect(nextInput.safeParse({ steps: [{ action: 'applyForMe', why }] }).success).toBe(false)
    expect(nextInput.safeParse({ steps: [{ action: 'rolesFit', why: ' ' }] }).success).toBe(false)
    expect(nextInput.safeParse({ steps: [step] }).success).toBe(true)
  })

  it('a Claude chat step keeps its prompt; one with no prompt, a link or an email address is dropped (#517)', () => {
    const prompt = 'Use CareerOS to find senior backend roles posted this week.'
    expect(
      keptSteps(ctx, [
        { action: 'inChat', why, target: TARGET.id, prompt: ` ${prompt} ` },
        { action: 'inChat', why: 'Again.', prompt: 'Use CareerOS to find more.' }
      ])
    ).toEqual([{ action: 'inChat', why, prompt }])
    for (const bad of [undefined, ' ', 'Use CareerOS to read https://x.test/jobs', 'Use CareerOS to email me@x.test'])
      expect(keptSteps(ctx, [{ action: 'inChat', why, prompt: bad }])).toEqual([])
  })

  it('code’s own kinds are never Claude’s to pick', () => {
    for (const action of CODE_STEPS) expect(nextInput.safeParse({ steps: [{ action, why }] }).success).toBe(false)
  })
})

describe('the tool Claude is offered', () => {
  it('lists every kind with the record it names, and has no label field', () => {
    const t = nextTool()
    expect(t.name).toBe('suggestNext')
    for (const k of NEXT_ACTION_NAMES) {
      if (CODE_STEPS.includes(k)) expect(t.description).not.toContain(`${k} (`)
      else expect(t.description).toContain(k)
    }
    expect(t.description).toContain('readFit (read how the person fits a saved job; target: the job’s id)')
    expect(Object.values(NEXT_ACTIONS)).toContain('fact')
    expect(JSON.stringify(t.inputSchema)).not.toMatch(/"label"/)
  })
})
