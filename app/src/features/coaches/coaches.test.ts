// The coach generator (#332): the Career coach's definition, built from its persona files.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  INTERVIEWER_FILES,
  careerCoach,
  interviewCoach,
  interviewers,
  networkingCoach,
  offerCoach,
  section,
  skillCoach,
  toolNames
} from '../../../scripts/build-coaches.mjs'
import { GROUP_NAMES, TOOLS, TOOL_GROUPS } from '../../ai/tools'
import { COACHES_NOT_PEOPLE } from '../settings/copy'
import { CAREER_COACH } from './career'
import { INTERVIEW_COACH } from './interview'
import { INTERVIEWER_CARES } from './interviewers'
import { NETWORKING_COACH } from './networking'
import { OFFER_COACH } from './offer'
import { SKILL_COACH } from './skill'
import { DEFINITIONS } from './index'

const persona = (f: string) => readFileSync(join(__dirname, '../../../../.claude/agents/careers', f), 'utf8')
const coachMd = persona('career-coach.md')
const recruiterMd = persona('recruiter.md')

describe('the Career coach definition', () => {
  it('is the checked-in file a fresh build makes', () => {
    expect(CAREER_COACH).toEqual(careerCoach(coachMd, recruiterMd, toolNames()))
    expect(DEFINITIONS.career).toBe(CAREER_COACH)
  })

  it('holds no blind spot, and has the rule against it', () => {
    const text = JSON.stringify(CAREER_COACH)
    expect(text).not.toContain(section(coachMd, 'Your blind spot').slice(0, 60))
    expect(text).not.toContain(section(recruiterMd, 'Your blind spot').slice(0, 60))
    expect(text).not.toMatch(/blind spot/i)
    expect(CAREER_COACH.rules[0]).toBe('Separate now from someday, and lead with now.')
  })

  it('names only tools that are in the registry, and holds the shared rules', () => {
    for (const t of CAREER_COACH.tools) expect(TOOLS, t).toHaveProperty(t)
    expect(CAREER_COACH.rules.some((r) => r.includes('[f:<id>]'))).toBe(true)
    expect(CAREER_COACH.rules.some((r) => r.startsWith('Fairness'))).toBe(true)
  })

  it('changes its hash when a persona section changes', () => {
    const changed = coachMd.replace('Warm, direct and practical.', 'Warm, direct, practical and brief.')
    expect(careerCoach(changed, recruiterMd, toolNames()).hash).not.toBe(CAREER_COACH.hash)
    // A change outside the sections it reads leaves it as it was.
    const elsewhere = coachMd.replace('### Coaching or role-play', '### Coaching, or role-play')
    expect(careerCoach(elsewhere, recruiterMd, toolNames()).hash).toBe(CAREER_COACH.hash)
  })

  it('carries no persona’s personal name, here or in the coach copy', () => {
    const names = ['Elaine', 'Okafor', 'Marcus', 'Bell']
    const copy = readFileSync(join(__dirname, '../chat/copy.ts'), 'utf8')
    for (const n of names) {
      expect(JSON.stringify(CAREER_COACH)).not.toMatch(new RegExp(`\\b${n}\\b`))
      expect(copy).not.toMatch(new RegExp(`\\b${n}\\b`))
    }
    expect(COACHES_NOT_PEOPLE).toBeTruthy()
  })
})

describe('the Skill coach definition (#444)', () => {
  const skillMd = persona('skill-coach.md')
  it('is the checked-in file a fresh build makes, and is in DEFINITIONS', () => {
    expect(SKILL_COACH).toEqual(skillCoach(skillMd, toolNames()))
    expect(DEFINITIONS.skill).toBe(SKILL_COACH)
    expect(SKILL_COACH.role).toBe('Skill coach')
  })
  it('has the persona file’s sections, keeps no blind spot, and has the rule against it', () => {
    for (const s of ['What you care about', 'How you talk', 'Your blind spot', 'How you work'])
      expect(section(skillMd, s).length).toBeGreaterThan(20)
    expect(JSON.stringify(SKILL_COACH)).not.toMatch(/blind spot/i)
    expect(SKILL_COACH.rules[0]).toMatch(/search step in every week/)
    expect(SKILL_COACH.rules.some((r) => r.startsWith('Fairness'))).toBe(true)
  })
  it('names only registry tools, a narrower list than the Career coach, and no personal name', () => {
    for (const t of SKILL_COACH.tools) expect(TOOLS, t).toHaveProperty(t)
    expect(SKILL_COACH.tools).toContain('skillMap')
    expect(SKILL_COACH.tools).not.toContain('writeResume')
    for (const n of ['Hana', 'Lindqvist']) expect(JSON.stringify(SKILL_COACH)).not.toMatch(new RegExp(`\\b${n}\\b`))
  })
})

describe('the Interview coach definition (#353)', () => {
  it('is the checked-in file a fresh build makes, with a stable hash, and is in DEFINITIONS', () => {
    expect(INTERVIEW_COACH).toEqual(interviewCoach(coachMd, toolNames()))
    expect(interviewCoach(coachMd, toolNames()).hash).toBe(INTERVIEW_COACH.hash)
    expect(DEFINITIONS.interview).toBe(INTERVIEW_COACH)
    expect(INTERVIEW_COACH.role).toBe('Interview coach')
  })
  it('has its own tools and none of the Career coach’s writers, the rule against the blind spot, and no name', () => {
    expect(INTERVIEW_COACH.tools).toEqual(expect.arrayContaining(['buildStory', 'listStories', 'getJob', 'handOver']))
    for (const t of ['writeResume', 'draftMessage', 'assessFit']) expect(INTERVIEW_COACH.tools).not.toContain(t)
    expect(INTERVIEW_COACH.rules[0]).toMatch(/one thing to practise now/)
    expect(JSON.stringify(INTERVIEW_COACH)).not.toMatch(/blind spot|\bElaine\b|\bOkafor\b/i)
  })
  it('the Career coach no longer has the Interview coach’s tools', () => {
    for (const t of ['buildStory', 'listStories']) expect(CAREER_COACH.tools).not.toContain(t)
  })
})

describe('the mock interviewers (#355)', () => {
  const managers = Object.fromEntries(
    INTERVIEWER_FILES.map((id) => [
      id,
      readFileSync(join(__dirname, '../../../../.claude/agents/hiring-managers', `${id}.md`), 'utf8')
    ])
  )
  it('are a fresh build of each persona’s "What you care about", and nothing else of the file', () => {
    expect(INTERVIEWER_CARES).toEqual(Object.fromEntries(interviewers(managers).map((x) => [x.id, x.cares])))
    const text = JSON.stringify(INTERVIEWER_CARES)
    expect(text).not.toMatch(/blind spot|How you work|You are /i)
    for (const md of Object.values(managers)) {
      const who = /^You are ([^,.]+)/m.exec(md)?.[1] ?? ''
      for (const part of who.split(/\s+/).filter((w) => /^[A-Z][a-z]+$/.test(w) && w.length > 2))
        expect(text, part).not.toContain(part)
    }
  })
})

describe('the Networking coach definition (#357)', () => {
  const agentMd = persona('placement-agent.md')
  it('is the checked-in file a fresh build makes, and is in DEFINITIONS', () => {
    expect(NETWORKING_COACH).toEqual(networkingCoach(agentMd, toolNames()))
    expect(DEFINITIONS.networking).toBe(NETWORKING_COACH)
    expect(NETWORKING_COACH.role).toBe('Networking coach')
  })
  it('never sets a quota, has only its own tools, and carries no persona name', () => {
    expect(NETWORKING_COACH.rules[0]).toMatch(/Never set a quota/)
    expect(NETWORKING_COACH.tools).toEqual(expect.arrayContaining(['listContacts', 'draftMessage', 'saveOutreachPlan']))
    expect(JSON.stringify(NETWORKING_COACH)).not.toMatch(/blind spot|\bRavi\b|\bMenon\b/i)
    expect(CAREER_COACH.tools).not.toContain('saveOutreachPlan')
  })
})

describe('the Offer coach definition (#360)', () => {
  const offerMd = persona('offer-coach.md')
  it('is the checked-in file a fresh build makes, and is in DEFINITIONS', () => {
    expect(OFFER_COACH).toEqual(offerCoach(offerMd, toolNames()))
    expect(DEFINITIONS.offer).toBe(OFFER_COACH)
    expect(OFFER_COACH.role).toBe('Offer coach')
  })
  it('has the persona file’s sections, keeps no blind spot, and leads with accepting as it is', () => {
    for (const s of ['What you care about', 'How you talk', 'Your blind spot', 'How you work'])
      expect(section(offerMd, s).length).toBeGreaterThan(20)
    const text = JSON.stringify(OFFER_COACH)
    expect(text).not.toMatch(/blind spot/i)
    expect(text).not.toContain(section(offerMd, 'Your blind spot').slice(0, 60))
    expect(OFFER_COACH.rules[0]).toMatch(/^Accepting an offer as it is is always a good choice/)
    expect(OFFER_COACH.rules.some((r) => /never give a market figure/i.test(r))).toBe(true)
    expect(OFFER_COACH.rules.some((r) => r.startsWith('Fairness'))).toBe(true)
  })
  it('reads offers and jobs, drafts only by draftOfferReply, and carries no persona name', () => {
    expect(OFFER_COACH.tools).toEqual(
      expect.arrayContaining(['compareOffers', 'draftOfferReply', 'listJobs', 'getJob', 'handOver'])
    )
    for (const t of OFFER_COACH.tools) expect(TOOLS, t).toHaveProperty(t)
    for (const t of ['draftMessage', 'writeResume', 'assessFit']) expect(OFFER_COACH.tools).not.toContain(t)
    expect(CAREER_COACH.tools).not.toContain('draftOfferReply')
    expect(JSON.stringify(OFFER_COACH)).not.toMatch(/\bNadia\b|\bBrennan\b/)
  })
})

describe('each coach’s tool groups (#514)', () => {
  it('names only groups in the set, each holding at least one tool on the coach’s list', () => {
    for (const def of Object.values(DEFINITIONS)) {
      expect(def.groups?.length, def.id).toBeGreaterThan(0)
      for (const g of def.groups ?? []) {
        expect(GROUP_NAMES, def.id).toContain(g)
        expect(
          TOOL_GROUPS[g].some((t: string) => def.tools.includes(t)),
          `${def.id} ${g}`
        ).toBe(true)
      }
    }
  })
})
