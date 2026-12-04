import { z } from 'zod'
import { INTERVIEWERS } from '../../model/types'
import { tool, type CardRef } from './types'

/**
 * Starts a mock interview (#355, docs/specs/interviews.md) with an interviewer named by role, for a saved job or in
 * general. Shows a Mock interview card; the questions are code's, from the person's confirmed achievements that fit the
 * job's requirements (or the requirements themselves), and each answer is the person's own.
 */
export const mockInterview = tool({
  name: 'mockInterview',
  kind: 'propose',
  description: `Start a mock interview: a card that asks up to five questions, made by code from the person’s confirmed achievements that fit a saved job’s requirements (or the requirements, or general ones), each with the interviewer’s follow-up, one at a time, with short checked feedback on each answer. The interviewer is one of: ${INTERVIEWERS.join(', ')}.`,
  input: z.object({ interviewer: z.enum(INTERVIEWERS), targetId: z.string().optional() }),
  output: z.object({ card: z.literal('mock'), interviewer: z.enum(INTERVIEWERS), targetId: z.string().optional() }),
  checks: ['questions by code', 'role names only', 'feedback checked'],
  run: (ctx, { interviewer, targetId }): CardRef => {
    const known = targetId && ctx.targets.some((t) => t.id === targetId) ? targetId : undefined
    return { card: 'mock', interviewer, ...(known ? { targetId: known } : {}) }
  }
})
