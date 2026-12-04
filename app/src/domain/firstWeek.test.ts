import { describe, expect, it } from 'vitest'
import { aProv, aRecord, aSource, aTarget } from '../test/builders'
import { FIRST_WEEK, FIRST_WEEK_WHY, proudDone } from '../features/chat/copy'
import { firstWeekItems } from '../features/chat/plans'
import { firstWeekPlan } from './firstWeek'

const empty = { records: [], sources: [], targets: [] }
const role = aRecord('position', { id: 'rec_role', title: 'PM', organization: 'Northwind Labs', start: '2022-01' })
const win = (n: number, over = {}) =>
  aRecord('achievement', { id: `rec_win_${n}`, positionId: 'rec_role', text: `Win ${n}`, ...over })
const step = (plan: ReturnType<typeof firstWeekPlan>, id: string) => plan.steps.find((s) => s.id === id)

describe('firstWeekPlan (PRD 6.5, 10)', () => {
  it('lists the items in order, the money item after the dates, none done with no data', () => {
    const plan = firstWeekPlan(empty)
    expect(plan.steps.map((s) => s.id)).toEqual(['resume', 'tell', 'job', 'dates', 'money', 'proud', 'break'])
    expect(plan.steps.every((s) => !s.done && s.why === undefined)).toBe(true)
  })

  it('ticks "resume" from a resume or LinkedIn source, and not from a pasted posting', () => {
    expect(step(firstWeekPlan({ ...empty, sources: [aSource({ kind: 'resume' })] }), 'resume')).toEqual({
      id: 'resume',
      done: true,
      why: 'resume'
    })
    expect(step(firstWeekPlan({ ...empty, sources: [aSource({ kind: 'linkedin' })] }), 'resume')?.why).toBe('linkedin')
    expect(step(firstWeekPlan({ ...empty, sources: [aSource({ kind: 'posting' })] }), 'resume')?.done).toBe(false)
  })

  it('ticks "job" when a job is saved', () => {
    expect(step(firstWeekPlan({ ...empty, targets: [aTarget()] }), 'job')).toEqual({
      id: 'job',
      done: true,
      why: 'job'
    })
  })

  it('ticks "proud" at three achievements of the most recent role that are not rejected', () => {
    const two = firstWeekPlan({ ...empty, records: [role, win(1), win(2), win(3, { prov: aProv('rejected') })] })
    expect(step(two, 'proud')?.done).toBe(false)
    const elsewhere = aRecord('achievement', { id: 'rec_other', positionId: 'rec_old', text: 'Old win' })
    expect(step(firstWeekPlan({ ...empty, records: [role, win(1), win(2), elsewhere] }), 'proud')?.done).toBe(false)
    const three = firstWeekPlan({ ...empty, records: [role, win(1), win(2), win(3)] })
    expect(step(three, 'proud')).toEqual({ id: 'proud', done: true, why: 'proud' })
    expect(three.role?.id).toBe('rec_role')
  })

  it("keeps the person's own ticks, with no reason", () => {
    const plan = firstWeekPlan({ ...empty, done: ['tell', 'money', 'job'] })
    expect(plan.steps.filter((s) => s.done).map((s) => s.id)).toEqual(['tell', 'job', 'money'])
    expect(plan.steps.every((s) => s.why === undefined)).toBe(true)
  })

  it('says why in words for each data tick', () => {
    const items = firstWeekItems(
      firstWeekPlan({ records: [role, win(1), win(2), win(3)], sources: [aSource()], targets: [aTarget()] })
    )
    expect(items.filter((i) => i.why).map((i) => [i.id, i.why])).toEqual([
      ['resume', FIRST_WEEK_WHY.resume],
      ['job', FIRST_WEEK_WHY.job],
      ['proud', proudDone('Northwind Labs')]
    ])
    expect(FIRST_WEEK_WHY.resume).toBe('Your resume is in your profile.')
  })
})

describe('the US items (PRD 6.5, v2.5 Appendix A)', () => {
  const label = (id: string) => firstWeekItems(firstWeekPlan(empty)).find((i) => i.id === id)?.label

  it('points to state unemployment insurance and COBRA for money, and severance and health cover dates', () => {
    expect(label('money')).toBe(FIRST_WEEK.money)
    expect(label('money')).toMatch(/unemployment insurance in your state/)
    expect(label('money')).toMatch(/COBRA/)
    expect(label('dates')).toMatch(/health cover/)
    expect(label('dates')).toMatch(/severance agreement/)
  })
})
