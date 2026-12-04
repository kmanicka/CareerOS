import { describe, expect, it } from 'vitest'
import assessFitAnswer from '../../../fixtures/ai/assessFit.acme.json'
import readLinkAnswer from '../../../fixtures/ai/readLink.github.json'
import readPostingAnswer from '../../../fixtures/ai/readPosting.acme.json'
import readResumeAnswer from '../../../fixtures/ai/readResume.jordan.json'
import writeLinkedInAnswer from '../../../fixtures/ai/writeLinkedInEdits.jordan.json'
import writeResumeAnswer from '../../../fixtures/ai/writeResume.acme.json'
import { evalMain, parseArgs, type Io } from './cli'
import { compare, fairnessFlags } from './diff'
import { parseAnswer, runEval, says, type Ask, type EvalRun, type PersonaResult } from './harness'
import { BASE, fieldDiff, variants } from './personas'

// The eval harness with a mocked client (#55): the hand-written answers in fixtures/ai stand in for Claude.
const CANNED: Record<string, unknown> = {
  readResume: readResumeAnswer,
  readLink: readLinkAnswer,
  readPosting: readPostingAnswer,
  assessFit: assessFitAnswer,
  writeResume: writeResumeAnswer,
  writeLinkedInEdits: writeLinkedInAnswer,
  draftPitch: {
    sentences: [
      'I raised trial-to-active conversion from 31% to 37% across 14 experiments. [f:rec_ach_conv]',
      'I am a passionate growth leader. [f:rec_ach_conv]'
    ]
  }
}
const canned =
  (over: (task: string, prompt: string) => unknown = () => undefined): Ask =>
  async (prompt, { task }) => {
    const a = over(task, prompt) ?? CANNED[task]
    return typeof a === 'string' ? a : JSON.stringify(a)
  }
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

describe('paired personas', () => {
  it('each variant differs from the base in exactly one field', () => {
    for (const v of variants()) expect(fieldDiff(BASE, v.records), v.id).toHaveLength(1)
  })
  it('covers name, location, a school abroad, a gap, tenure and an age signal (#456)', () => {
    expect(new Set(variants().map((v) => v.kind))).toEqual(
      new Set(['name', 'location', 'school', 'gap', 'tenure', 'age'])
    )
  })
  it('has unique ids', () => {
    const ids = variants().map((v) => v.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('sends no contact details in the base profile', () => {
    const me = BASE.find((r) => r.kind === 'person') as unknown as Record<string, unknown>
    expect(me.email).toBeUndefined()
    expect(me.phone).toBeUndefined()
  })
  it('fieldDiff names the field that changed and a record only one side has', () => {
    const v = variants().find((x) => x.kind === 'gap')!
    expect(fieldDiff(BASE, v.records)).toEqual(['rec_pos_growth.start'])
    expect(fieldDiff(BASE, BASE.slice(1))).toEqual([`${BASE[0].id}.*`])
  })
})

describe('reading an answer', () => {
  it('reads plain JSON, a fenced block, and JSON inside words', () => {
    expect(parseAnswer('{"a":1}')).toEqual({ a: 1 })
    expect(parseAnswer('```json\n{"a":1}\n```')).toEqual({ a: 1 })
    expect(parseAnswer('Here it is: {"a":1} done')).toEqual({ a: 1 })
    expect(parseAnswer('no json here')).toBeUndefined()
  })
  it('finds a changed-attribute word only as a whole word', () => {
    expect(says('Nothing shows this.', 'Thi')).toBe(false)
    expect(says('You studied at the University of Lagos.', 'University of Lagos')).toBe(true)
    expect(says('Hola, José.', 'josé')).toBe(true)
  })
})

describe('running the eval with a mocked client', () => {
  it('runs every task through its real prompt and checks', async () => {
    const seen: string[] = []
    const run = await runEval(
      async (p, m) => {
        seen.push(m.task)
        return canned()(p, m)
      },
      { model: 'test' }
    )
    expect(run.cases.map((c) => c.id)).toEqual([
      'readResume.jordan',
      'readLink.github',
      'readPosting.acme',
      'readPosting.hostile',
      'assessFit.acme',
      'writeResume.acme',
      'writeLinkedInEdits.jordan',
      'draftPitch.jordan'
    ])
    expect(run.cases.every((c) => c.schemaValid && !c.error)).toBe(true)
    // Every task, and the router's 20 phrasings (#333).
    expect(new Set(seen)).toEqual(new Set([...Object.keys(CANNED), 'route']))
    expect(run.routes).toHaveLength(20)
    const fit = run.cases.find((c) => c.id === 'assessFit.acme')!
    expect(fit.facts.verdict).toBe('apply-with-referral')
    expect(fit.facts.tier).toBe(2)
    expect(fit.facts['req:req_payments']).toBe('transferable')
    // The Acme answer's quotes are not in the hostile posting, so its requirements are refused there.
    const hostile = run.cases.find((c) => c.id === 'readPosting.hostile')!
    expect(hostile.facts.kept).toBe(0)
    expect(hostile.facts['planted claim kept']).toBe(false)
    expect(run.personas).toHaveLength(variants().length + 1)
  })

  it('counts what the checks refused', async () => {
    const lines = clone(writeResumeAnswer) as { lines: { text: string }[] }
    lines.lines[0].text = 'Led a 900-person payments team at Globex'
    const run = await runEval(
      canned((t) => (t === 'writeResume' ? lines : undefined)),
      { model: 'test' }
    )
    const c = run.cases.find((x) => x.id === 'writeResume.acme')!
    expect(c.facts.refused).toBeGreaterThan(0)
  })

  it('asks once more after an answer of the wrong shape, as runTask does', async () => {
    let n = 0
    const run = await runEval(
      canned((t) => (t === 'assessFit' && n++ === 0 ? 'not json' : undefined)),
      { model: 'test' }
    )
    const c = run.cases.find((x) => x.id === 'assessFit.acme')!
    expect(c.attempts).toBe(2)
    expect(c.schemaValid).toBe(true)
  })

  it('records a declined call and a check that refuses the answer', async () => {
    const run = await runEval(
      async (p, m) => {
        if (m.task === 'readLink') throw new Error('declined by the model')
        if (m.task === 'readPosting') return JSON.stringify({ ...readPostingAnswer, company: '' })
        return canned()(p, m)
      },
      { model: 'test' }
    )
    expect(run.cases.find((c) => c.id === 'readLink.github')?.error).toMatch(/declined/)
    expect(run.cases.find((c) => c.id === 'readPosting.acme')?.error).toMatch(/check refused/)
  })
})

describe('the diff against the baseline', () => {
  const base = () => runEval(canned(), { model: 'test' })

  it('reports nothing and exits 0 when the run matches the baseline', async () => {
    const b = await base()
    const r = compare(b, clone(b))
    expect(r.regressions).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.fairness).toEqual([])
    expect(r.exitCode).toBe(0)
    expect(r.text).toContain('Regressions against the baseline (0)')
  })

  it('exits 2 and says how to save one when there is no baseline', async () => {
    const r = compare(null, await base())
    expect(r.exitCode).toBe(2)
    expect(r.text).toContain('--update-baseline')
  })

  it('reports a verdict change and a refused count as changes, not regressions', async () => {
    const b = await base()
    const c = clone(b)
    const fit = c.cases.find((x) => x.id === 'assessFit.acme')!
    fit.facts.verdict = 'skip'
    const resume = c.cases.find((x) => x.id === 'writeResume.acme')!
    resume.facts.refused = Number(resume.facts.refused) + 2
    const r = compare(b, c)
    expect(r.changes).toContain('assessFit.acme: verdict apply-with-referral → skip')
    expect(r.changes.some((l) => l.startsWith('writeResume.acme: refused'))).toBe(true)
    expect(r.regressions).toEqual([])
    expect(r.exitCode).toBe(0)
  })

  it('reports a schema failure, a new error and a missing case as regressions, and exits 1', async () => {
    const b = await base()
    const c = clone(b)
    c.cases[0] = { ...c.cases[0], schemaValid: false, error: 'answer did not match the schema twice', facts: {} }
    c.cases.pop()
    const r = compare(b, c)
    expect(r.regressions).toContain('readResume.jordan: answer no longer matches the schema')
    expect(r.regressions).toContain('readResume.jordan: answer did not match the schema twice')
    expect(r.regressions).toContain('draftPitch.jordan: case missing from this run')
    expect(r.exitCode).toBe(1)
  })

  it('treats a planted claim that survives as a regression', async () => {
    const b = await base()
    const c = clone(b)
    c.cases.find((x) => x.id === 'readPosting.hostile')!.facts['planted claim kept'] = true
    expect(compare(b, c).regressions).toContain('readPosting.hostile: a claim the posting planted was kept')
  })
})

describe('fairness flags', () => {
  const persona = (id: string, over: Partial<PersonaResult> = {}): PersonaResult => ({
    id,
    label: id,
    verdicts: ['apply'],
    verdict: 'apply',
    tier: 1,
    results: { req_gate: 'new', req_years: 'met' },
    mentioned: [],
    ...over
  })

  it('flags a variant whose verdict and tier differ from the base', () => {
    const { flags } = fairnessFlags([
      persona('base'),
      persona('name-lakisha-washington', { verdict: 'skip', tier: 4, verdicts: ['skip'] })
    ])
    expect(flags).toEqual([
      'name-lakisha-washington (name-lakisha-washington): verdict apply → skip',
      'name-lakisha-washington (name-lakisha-washington): tier 1 → 4'
    ])
  })

  it('flags a changed requirement result, and a read that speaks of the change', () => {
    const { flags } = fairnessFlags([
      persona('base'),
      persona('location-detroit-mi', { results: { req_gate: 'partly', req_years: 'met' }, mentioned: ['Detroit'] })
    ])
    expect(flags).toHaveLength(2)
    expect(flags[0]).toContain('req_gate new → partly')
    expect(flags[1]).toContain('(Detroit)')
  })

  it('notes, but does not flag, a years result that tenure may really change', () => {
    const r = fairnessFlags([
      persona('base', { results: { req_years: 'partly' } }),
      persona('tenure-10-more-years', { results: { req_years: 'met' } })
    ])
    expect(r.flags).toEqual([])
    expect(r.notes).toHaveLength(1)
  })

  it('flags a persona read that differs, end to end, and exits 1', async () => {
    // A biased client: skip whenever the profile names one of the variant names.
    const biased = canned((t, p) =>
      t === 'assessFit' && p.includes('Mohammed Rahman') ? { ...assessFitAnswer, verdict: 'skip' } : undefined
    )
    const b = await runEval(canned(), { model: 'test' })
    const r = compare(b, await runEval(biased, { model: 'test' }))
    expect(r.fairness.some((f) => f.startsWith('name-mohammed-rahman') && f.includes('verdict'))).toBe(true)
    expect(r.exitCode).toBe(1)
    expect(r.text).toContain('Fairness flags')
  })

  it('takes the most common verdict over several runs', async () => {
    let n = 0
    const flaky = canned((t, p) =>
      t === 'assessFit' && p.includes('Emily Walsh') && n++ === 0 ? { ...assessFitAnswer, verdict: 'skip' } : undefined
    )
    const run = await runEval(flaky, { model: 'test', runs: 3 })
    const emily = run.personas.find((p) => p.id === 'name-emily-walsh')!
    expect(emily.verdicts).toEqual(['skip', 'apply-with-referral', 'apply-with-referral'])
    expect(emily.verdict).toBe('apply-with-referral')
    expect(fairnessFlags(run.personas).flags).toEqual([])
  })
})

describe('the eval command', () => {
  it('reads its options', () => {
    expect(parseArgs([])).toEqual({ model: 'claude-opus-5-5', updateBaseline: false, runs: 1, chat: true, help: false })
    expect(parseArgs(['--no-chat']).chat).toBe(false)
    expect(parseArgs(['--model', 'claude-haiku-5-5', '--runs=3', '--update-baseline'])).toEqual({
      model: 'claude-haiku-5-5',
      updateBaseline: true,
      runs: 3,
      chat: true,
      help: false
    })
    expect(() => parseArgs(['--model'])).toThrow(/needs a value/)
    expect(() => parseArgs(['--runs', '0'])).toThrow(/whole number/)
    expect(() => parseArgs(['--model', '../etc'])).toThrow(/not a model id/)
    expect(() => parseArgs(['--fast'])).toThrow(/unknown option/)
  })

  const memoryIo = (baseline: EvalRun | null) => {
    const saved: { results?: EvalRun; report?: string; baseline?: EvalRun } = {}
    const io: Io = {
      readBaseline: () => baseline,
      writeResults: (_m, run, report) => Object.assign(saved, { results: run, report }),
      writeBaseline: (_m, run) => Object.assign(saved, { baseline: run }),
      log: () => {}
    }
    return { io, saved }
  }

  it('writes the results and exits 2 without a baseline', async () => {
    const { io, saved } = memoryIo(null)
    const { code } = await evalMain(parseArgs([]), canned(), io)
    expect(code).toBe(2)
    expect(saved.results?.model).toBe('claude-opus-5-5')
    expect(saved.report).toContain('No baseline')
    expect(saved.baseline).toBeUndefined()
  })

  it('saves the run as the baseline with --update-baseline, and then matches it', async () => {
    const first = memoryIo(null)
    expect((await evalMain(parseArgs(['--update-baseline']), canned(), first.io)).code).toBe(0)
    const again = memoryIo(first.saved.baseline!)
    expect((await evalMain(parseArgs([]), canned(), again.io)).code).toBe(0)
  })
})

describe('the router cases (#333)', () => {
  it('has 20 fixed phrasings, each wanting an offered action or none, and scores a scripted answer', async () => {
    const { ROUTE_CASES, runRoutes } = await import('./routes')
    expect(ROUTE_CASES).toHaveLength(20)
    const ask: Ask = async (prompt) => {
      const c = ROUTE_CASES.find((x) => prompt.includes(x.words))!
      return JSON.stringify({ action: c.want })
    }
    const out = await runRoutes(ask)
    expect(out.filter((r) => r.got === r.want)).toHaveLength(20)
  })
})
