import { describe, expect, it } from 'vitest'
import { aPath } from '../test/builders'
import { pathDone, pathFigures, pathWeeks, weekNow, weekToShow } from './paths'

const step = (id: string, week: number, hours: number, done = false) => ({ id, text: id, hours, week, done })

describe('a learning path’s figures (#530)', () => {
  it('counts hours and steps done, and works out the target date from the hours left at the hours a week', () => {
    const p = aPath({
      hoursPerWeek: 6,
      steps: [step('a', 1, 4, true), step('b', 1, 3), step('c', 2, 5, true), step('d', 2, 2.5), step('e', 3, 8)]
    })
    // 22.5 hours, 9 done: 13.5 left at 6 a week is 3 weeks from today.
    expect(pathFigures(p, '2026-12-03')).toEqual({
      hoursDone: 9,
      hours: 22.5,
      stepsDone: 2,
      steps: 5,
      hoursLeft: 13.5,
      target: '2026-12-24'
    })
  })

  it('has no target date once every step is done', () => {
    const p = aPath({ steps: [step('a', 1, 2, true)] })
    expect(pathFigures(p, '2026-12-03').target).toBeNull()
    expect(pathDone(p)).toBe(true)
    expect(pathDone(aPath({ steps: [] }))).toBe(false)
  })

  it('knows the week today falls in, from the start day; week 1 before it starts', () => {
    const p = aPath({ start: '2026-11-23' })
    expect(weekNow(p, '2026-11-20')).toBe(1)
    expect(weekNow(p, '2026-11-29')).toBe(1)
    expect(weekNow(p, '2026-11-30')).toBe(2)
    expect(weekNow(p, '2026-12-06')).toBe(2)
    expect(weekNow(p, '2026-12-07')).toBe(3)
  })

  it('groups steps by week, in order, with each week’s days and hours', () => {
    const p = aPath({ start: '2026-11-23', steps: [step('c', 3, 5), step('a', 1, 4), step('b', 1, 3)] })
    expect(pathWeeks(p).map((w) => [w.week, w.from, w.to, w.hours, w.steps.map((s) => s.id)])).toEqual([
      [1, '2026-11-23', '2026-11-29', 7, ['a', 'b']],
      [3, '2026-12-07', '2026-12-13', 5, ['c']]
    ])
  })

  it('shows this week first; else the first week with a step to do; else the last week', () => {
    const p = aPath({ start: '2026-11-23', steps: [step('a', 1, 4, true), step('b', 2, 3), step('c', 3, 5)] })
    expect(weekToShow(p, '2026-12-01')?.week).toBe(2)
    expect(weekToShow(p, '2027-02-01')?.week).toBe(2)
    const done = aPath({ steps: [step('a', 1, 4, true), step('b', 2, 3, true)] })
    expect(weekToShow(done, '2027-02-01')?.week).toBe(2)
    expect(weekToShow(aPath({ steps: [] }), '2026-12-01')).toBeNull()
  })
})
