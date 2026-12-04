// The 16-tool cap (#541): the platform refuses a `sample` call that offers more than MAX_TOOLS tools, useTools,
// suggestNext and handOver counted. Every built-in coach, in each conversation type, fetching or not, started or not,
// stays within it in every round, however many groups it loads.
import { describe, expect, it } from 'vitest'
import { DEFINITIONS } from '../features/coaches/coaches'
import { BUILT_IN_COACHES } from '../model/types'
import { MAX_TOOLS } from '../runtime/limits'
import type { ChatStep, ChatTurn } from '../runtime/local'
import { aTarget, fakeRuntime } from '../test/builders'
import { FIT, RESUME_RECORDS, TARGET } from '../test/fixtures/resumeFixtures'
import { runTurn, type TurnRequest } from './chat'
import type { CoachDefinition } from './context'
import { GROUP_NAMES, TOOLS, fitGroups, groupsAllowed, startGroups, toolsFor, type ToolGroup } from './tools'

const ACCEPTED = aTarget({ id: 'tgt_acc', company: 'Globex', role: 'PM', status: 'Accepted' })
const tool = (name: string, input: Record<string, unknown> = {}): ChatStep => ({ toolCall: { name, input } })

function request(coach: CoachDefinition, type: 'topic' | 'job', started: boolean, words: string): TurnRequest {
  const target = started ? { ...TARGET, status: 'Accepted' as const } : TARGET
  return {
    coach,
    records: RESUME_RECORDS,
    direction: null,
    messages: [],
    message: { words },
    maxBytes: 262_144,
    conversationType: type,
    ...(type === 'job' ? { job: { target, fit: FIT } } : {}),
    tools: {
      records: RESUME_RECORDS,
      sources: [],
      targets: started ? [target, ACCEPTED] : [target],
      fits: new Map([[TARGET.id, FIT]]),
      answers: [],
      direction: null,
      contacts: [],
      breaks: [],
      resumes: [],
      plans: [],
      today: new Date('2026-11-28T12:00:00Z')
    }
  }
}

/** Plays a turn that loads every group the coach may use, one a round, and gives the tools each call offered. */
async function offeredEachRound(coach: CoachDefinition, type: 'topic' | 'job', started: boolean, fetch: boolean) {
  const groups = groupsAllowed(coach.tools, { fetching: fetch })
  const chat: ChatTurn[] = [...groups.map((g) => [tool('useTools', { group: g })]), [{ text: 'Done.' }]]
  const rt = fakeRuntime({ chat, ai: { secondOpinion: { verdicts: [] } } } as never)
  const words = fetch ? 'Is https://acme.example/jobs/1 a fit?' : 'What next?'
  const out = await runTurn(rt, request(coach, type, started, words), { enabled: true })
  return { out, calls: rt.chatCalls.map((c) => c.tools) }
}

const OWN: CoachDefinition = {
  id: 'coach_all',
  role: 'Everything coach',
  voice: 'Plain.',
  rules: [],
  tools: Object.keys(TOOLS),
  groups: GROUP_NAMES,
  hash: 'h'
}

describe('at most MAX_TOOLS tools a call (#541)', () => {
  it('is the platform’s 16', () => expect(MAX_TOOLS).toBe(16))

  for (const id of [...BUILT_IN_COACHES, 'own'] as const)
    for (const type of ['topic', 'job'] as const)
      for (const started of [false, true])
        for (const fetch of [false, true])
          it(`${id}, ${type}${started ? ', started' : ''}${fetch ? ', fetching' : ''}: every round within the cap`, async () => {
            const coach = id === 'own' ? OWN : DEFINITIONS[id]
            const { out, calls } = await offeredEachRound(coach, type, started, fetch)
            expect(out.end).toBe('end')
            expect(calls.length).toBeGreaterThan(1)
            for (const offered of calls) expect(offered.length).toBeLessThanOrEqual(MAX_TOOLS)
          })

  it('a built-in coach’s first call, fetching nothing, stays well under the cap', () => {
    for (const id of BUILT_IN_COACHES)
      for (const type of ['topic', 'job'] as const)
        for (const started of [false, true]) {
          const c = DEFINITIONS[id]
          const count = (gs: ToolGroup[]) =>
            toolsFor(type, { coach: c.tools, groups: gs, fetching: false, started }).length
          const first = fitGroups(startGroups(type, c.groups, { fetching: false, started }), count)
          expect(first).toEqual(
            startGroups(type, c.groups, { fetching: false, started }).filter((g) => first.includes(g))
          )
          expect(count(first) + 2, `${id} ${type}`).toBeLessThanOrEqual(MAX_TOOLS - 3)
        }
  })

  it('loading a group past the cap unloads the least recently loaded, and says so', async () => {
    const coach = DEFINITIONS.career
    const rt = fakeRuntime({
      chat: [
        [tool('useTools', { group: 'jobs' })],
        [tool('useTools', { group: 'resume' })],
        [tool('useTools', { group: 'fit' })],
        [{ text: 'Done.' }]
      ],
      ai: { secondOpinion: { verdicts: [] } }
    } as never)
    await runTurn(rt, request(coach, 'topic', false, 'What next?'), { enabled: true })
    const result = (i: number) =>
      rt.chatCalls[i].messages
        .flatMap((m) => (typeof m.content === 'string' ? [] : m.content))
        .flatMap((p) => (p.type === 'tool_result' ? [p.content] : []))
        .at(-1)
    // profile (8) and jobs (4) fit; resume (4) does not beside both, so profile, loaded first, goes.
    expect(result(1)).toContain('"loaded":"jobs"')
    expect(result(1)).not.toContain('unloaded')
    expect(JSON.parse(result(2)!)).toMatchObject({ loaded: 'resume', unloaded: ['profile'] })
    expect(rt.chatCalls[2].tools).toContain('writeResume')
    expect(rt.chatCalls[2].tools).not.toContain('listFacts')
    for (const c of rt.chatCalls) expect(c.tools.length).toBeLessThanOrEqual(MAX_TOOLS)
  })

  it('the scripted runtime refuses more than MAX_TOOLS, as the platform does', async () => {
    const rt = fakeRuntime({ chat: [[{ text: 'Hi.' }]] } as never)
    const tools = Array.from({ length: MAX_TOOLS + 1 }, (_, i) => ({
      name: `t${i}`,
      description: 'x',
      inputSchema: { type: 'object' as const }
    }))
    await expect(rt.ai.chat({ messages: [{ role: 'user', content: 'hi' }], tools })).rejects.toThrow(/at most 16 tools/)
  })
})
