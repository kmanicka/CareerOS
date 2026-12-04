// Mock interviews (#355, docs/specs/interviews.md): questions by code from the job, the person's own answers, checked
// feedback, a run document so a reload resumes it, role names only, and the same feedback prompt for paired personas.
import { describe, expect, it } from 'vitest'
import type { Message, Rec } from '../../model/types'
import { aConversation, aCoachMessage, fakeRuntime, seededRepo } from '../../test/builders'
import { RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import { BASE, variants } from '../../test/eval/personas'
import { createChatStore } from './chatStore'
import { INTERVIEW_HELLO, INTERVIEWER_ROLES, MOCK_FIXED } from './copy'
import { mockQuestions } from './mockInterview'

const confirmAll = (recs: Rec[]): Rec[] => recs.map((r) => ({ ...r, prov: { ...r.prov, review: 'confirmed' } }))
const ALL = confirmAll(RESUME_RECORDS)
const sql = ALL.find((r) => r.kind === 'skill' && r.name === 'SQL')!
const POINTS = { points: [{ text: 'Say how it turned out for the team.', facts: [] }] }

async function start(ai: Record<string, unknown> = { mockFeedback: POINTS }, records = ALL, repo0?: unknown) {
  const rt = fakeRuntime({
    ai: { route: { action: 'none' }, secondOpinion: { verdicts: [] }, ...ai },
    chat: [
      [{ toolCall: { name: 'mockInterview', input: { interviewer: 'startup-cto', targetId: TARGET.id } } }],
      [{ text: 'Here is a mock interview.' }]
    ]
  } as never)
  const repo =
    (repo0 as Awaited<ReturnType<typeof seededRepo>>) ??
    (await seededRepo(rt, {
      records,
      targets: [TARGET],
      conversations: [
        aConversation({ id: 'c1', coach: 'interview', messages: [aCoachMessage([INTERVIEW_HELLO], 'h', 'interview')] })
      ]
    }))
  const store = createChatStore(repo, rt, { id: 'c1', coach: 'interview', chat: true })
  await store.getState().load()
  return { rt, repo, store }
}
const mockMsg = (m: Message[]) => m.find((x) => x.blocks.some((b) => b.kind === 'card' && b.card.type === 'mock'))!
const mockCard = (m: Message[]) => {
  const b = mockMsg(m).blocks.find((x) => x.kind === 'card' && x.card.type === 'mock')
  if (b?.kind !== 'card' || b.card.type !== 'mock') throw new Error('no mock card')
  return b.card
}

describe('the questions (#355)', () => {
  it('come from the job’s core requirements first, never a must-have only the person can answer', () => {
    const qs = mockQuestions(TARGET, [], 'startup-cto')
    const gates = TARGET.requirements.filter((q) => q.tier === 'gate').map((q) => q.id)
    expect(qs.length).toBeGreaterThan(0)
    expect(qs.length).toBeLessThanOrEqual(5)
    expect(qs.some((q) => gates.includes(q.requirementId ?? ''))).toBe(false)
    expect(mockQuestions(null, ALL, 'startup-cto')[0].question).toBe('Tell me about yourself.')
  })
  it('walk through a confirmed achievement that shares a meaningful word with the requirement, each one once (#473)', () => {
    const qs = mockQuestions(TARGET, ALL, 'startup-cto')
    const sqlQ = qs.find((q) => q.requirementId === 'req_sql')!
    // "Comfort with SQL and dashboards" fits the dashboards achievement, in its own words.
    expect(sqlQ.recordId).toBe('rec_ach_dash')
    expect(sqlQ.question).toMatch(
      /^Walk me through this: “Shipped self-serve dashboards.*”\. What did you do yourself, and what went wrong\?/
    )
    // "Experience" never matches "experiments", and "with" is no match: the payments requirement keeps its template.
    const pay = qs.find((q) => q.requirementId === 'req_payments')!
    expect(pay.recordId).toBeUndefined()
    expect(pay.question).toMatch(/^Walk me through your experience with this: Experience shipping payments/)
    const ids = qs.flatMap((q) => (q.recordId ? [q.recordId] : []))
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('only ever name a confirmed achievement', () => {
    const unconfirmed = ALL.map((r) =>
      r.id === 'rec_ach_dash' ? { ...r, prov: { ...r.prov, review: 'unreviewed' } } : r
    ) as Rec[]
    const qs = mockQuestions(TARGET, unconfirmed, 'startup-cto')
    expect(qs.some((q) => q.recordId === 'rec_ach_dash')).toBe(false)
    expect(qs.map((q) => q.question).join(' ')).not.toContain('self-serve dashboards')
  })
  it('give the interviewer its fixed follow-ups, in turn', () => {
    const cto = mockQuestions(TARGET, ALL, 'startup-cto')
    expect(cto[0].question).toMatch(/Then: which part did you build and ship yourself\?$/)
    expect(cto[1].question).toMatch(/Then: what would you do differently now\?$/)
    for (const q of cto) expect(q.question.length).toBeLessThanOrEqual(400)
  })
  it('name the interviewer by role only, never a persona’s name', () => {
    const roles = JSON.stringify(INTERVIEWER_ROLES)
    for (const n of ['Dana', 'Kowalski']) expect(roles).not.toContain(n)
  })
})

describe('a mock interview in a conversation (#355)', () => {
  it('asks, keeps the person’s answer, writes checked feedback, and resumes after a reload', async () => {
    const first = await start()
    await first.store.getState().send([{ kind: 'words', text: 'can we practise for the Acme job?' }])
    const msg = mockMsg(first.store.getState().conv!.messages)
    const n = mockCard(first.store.getState().conv!.messages).turns.length
    await first.store.getState().answerMock(msg.id, 0, 'I wrote the SQL for our pricing dashboard.')
    let card = mockCard(first.store.getState().conv!.messages)
    expect(card.turns[0]).toMatchObject({ answer: 'I wrote the SQL for our pricing dashboard.' })
    expect(card.turns[0].feedback).toEqual([{ text: 'Say how it turned out for the team.', facts: [] }])
    expect(card.runId).toBeTruthy()
    const run = await first.repo.runs.get(card.runId!)
    expect(run?.status).toBe('waiting')

    // A reload: a new store over the same data continues the same run at the next question.
    const again = await start(undefined, ALL, first.repo)
    for (let i = 1; i < n; i++) await again.store.getState().answerMock(msg.id, i, `Answer ${i}.`)
    card = mockCard(again.store.getState().conv!.messages)
    expect(card.turns.every((t) => t.answer && t.feedback)).toBe(true)
    expect(card.ended).toBe('done')
    expect((await again.repo.runs.get(card.runId!))?.status).toBe('done')
  })

  it('drops a point that says more than the facts, and gives the fixed points when Claude can’t answer', async () => {
    const inflated = { mockFeedback: { points: [{ text: 'You led a team of 40 on SQL.', facts: [sql.id] }] } }
    const a = await start(inflated)
    await a.store.getState().send([{ kind: 'words', text: 'can we practise for the Acme job?' }])
    const msg = mockMsg(a.store.getState().conv!.messages)
    await a.store.getState().answerMock(msg.id, 0, 'I used SQL.')
    const card = mockCard(a.store.getState().conv!.messages)
    expect(card.turns[0].feedback?.map((p) => p.text)).toEqual(MOCK_FIXED)
    expect(card.turns[0].fixed).toBe(true)
  })

  it('Stop ends it and keeps what was said', async () => {
    const a = await start()
    await a.store.getState().send([{ kind: 'words', text: 'can we practise for the Acme job?' }])
    const msg = mockMsg(a.store.getState().conv!.messages)
    await a.store.getState().answerMock(msg.id, 0, 'I used SQL.')
    await a.store.getState().stopMock(msg.id)
    const card = mockCard(a.store.getState().conv!.messages)
    expect(card.ended).toBe('stopped')
    expect(card.turns[0].answer).toBe('I used SQL.')
  })

  it('paired personas send the same feedback prompt: no name, school, place or date reaches it', async () => {
    const prompts: string[] = []
    for (const v of [{ records: BASE }, ...variants().filter((x) => ['name', 'school', 'age'].includes(x.kind))]) {
      const a = await start(undefined, confirmAll(v.records))
      await a.store.getState().send([{ kind: 'words', text: 'can we practise for the Acme job?' }])
      const msg = mockMsg(a.store.getState().conv!.messages)
      await a.store.getState().answerMock(msg.id, 0, 'I used SQL for pricing.')
      prompts.push(String(a.rt.asked.mockFeedback[0]))
    }
    expect(new Set(prompts).size).toBe(1)
  })

  it.each([
    ['a stitched point with no fact named', 'You led the self-serve dashboards that added $2.4M ARR.'],
    ['a figure only the typed answer has (a typo)', 'Lead with the $24M ARR result.'],
    ['a point that calls the answer verified', 'Interviewers will see this result as verified.']
  ])('drops %s (the 2.1 red team)', async (_what, text) => {
    const a = await start({ mockFeedback: { points: [{ text, facts: [] }] } })
    await a.store.getState().send([{ kind: 'words', text: 'can we practise for the Acme job?' }])
    const msg = mockMsg(a.store.getState().conv!.messages)
    await a.store.getState().answerMock(msg.id, 0, 'I added $24M ARR with self-serve dashboards.')
    expect(mockCard(a.store.getState().conv!.messages).turns[0].feedback?.map((p) => p.text)).toEqual(MOCK_FIXED)
  })

  it('sends the achievement a question walks through to its feedback, so a point can name it (#473)', async () => {
    const a = await start()
    await a.store.getState().send([{ kind: 'words', text: 'can we practise for the Acme job?' }])
    const msg = mockMsg(a.store.getState().conv!.messages)
    const turns = mockCard(a.store.getState().conv!.messages).turns
    const i = turns.findIndex((t) => t.recordId === 'rec_ach_dash')
    expect(i).toBeGreaterThanOrEqual(0)
    for (let k = 0; k <= i; k++) await a.store.getState().answerMock(msg.id, k, 'I shipped the dashboards.')
    expect(String(a.rt.asked.mockFeedback[i])).toContain('rec_ach_dash')
  })

  it('never sends a school to the feedback prompt, even for a degree requirement', async () => {
    const a = await start()
    await a.store.getState().send([{ kind: 'words', text: 'can we practise for the Acme job?' }])
    const msg = mockMsg(a.store.getState().conv!.messages)
    for (let i = 0; i < mockCard(a.store.getState().conv!.messages).turns.length; i++)
      await a.store.getState().answerMock(msg.id, i, 'I did an MBA.')
    for (const school of ALL.flatMap((r) => (r.kind === 'education' ? [r.school] : [])))
      expect(JSON.stringify(a.rt.asked.mockFeedback)).not.toContain(school)
  })
})
