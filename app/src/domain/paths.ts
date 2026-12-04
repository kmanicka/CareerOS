import type { LearningPath } from '../model/types'
import { daysBetween } from './days'

// A learning path's figures, drawn by code (PRD v2.5 8.1): what is done, the week it is now, each week's days and
// steps, and the target date worked out from the hours left at the person's hours a week.

type Step = LearningPath['steps'][number]

/** The day `n` days after `day` ('YYYY-MM-DD'). */
function addDays(day: string, n: number): string {
  const t = Date.parse(`${day}T00:00:00Z`)
  return Number.isNaN(t) ? day : new Date(t + n * 86_400_000).toISOString().slice(0, 10)
}

export interface PathFigures {
  hoursDone: number
  hours: number
  stepsDone: number
  steps: number
  hoursLeft: number
  /** The day it would be done at the hours a week, from `today`; null once every step is done. */
  target: string | null
}

export function pathFigures(path: LearningPath, today: string): PathFigures {
  const sum = (xs: Step[]) => xs.reduce((n, s) => n + s.hours, 0)
  const done = path.steps.filter((s) => s.done)
  const hours = sum(path.steps)
  const hoursDone = sum(done)
  const hoursLeft = hours - hoursDone
  const weeks = Math.ceil(hoursLeft / Math.max(1, path.hoursPerWeek))
  return {
    hoursDone,
    hours,
    stepsDone: done.length,
    steps: path.steps.length,
    hoursLeft,
    target: hoursLeft > 0 ? addDays(today, weeks * 7) : null
  }
}

/** The path's week `today` falls in, from 1 (week 1 starts on `start`); 1 before it starts. */
export function weekNow(path: LearningPath, today: string): number {
  const d = daysBetween(path.start, today)
  return d === undefined || d < 0 ? 1 : Math.floor(d / 7) + 1
}

export interface PathWeek {
  week: number
  /** The week's first and last day. */
  from: string
  to: string
  steps: Step[]
  hours: number
}

/** The path's steps by week, in order. Only weeks that have steps. */
export function pathWeeks(path: LearningPath): PathWeek[] {
  const by = new Map<number, Step[]>()
  for (const s of path.steps) by.set(s.week, [...(by.get(s.week) ?? []), s])
  return [...by.entries()]
    .sort(([a], [b]) => a - b)
    .map(([week, steps]) => ({
      week,
      from: addDays(path.start, (week - 1) * 7),
      to: addDays(path.start, week * 7 - 1),
      steps,
      hours: steps.reduce((n, s) => n + s.hours, 0)
    }))
}

/**
 * The week to show first: this week, if it has steps; else the first week with a step not done; else the last week.
 * Null for a path with no steps.
 */
export function weekToShow(path: LearningPath, today: string): PathWeek | null {
  const weeks = pathWeeks(path)
  const now = weekNow(path, today)
  return (
    weeks.find((w) => w.week === now) ??
    weeks.find((w) => w.steps.some((s) => !s.done)) ??
    weeks[weeks.length - 1] ??
    null
  )
}

/** True once every step is done. */
export const pathDone = (path: LearningPath) => path.steps.length > 0 && path.steps.every((s) => s.done)
