import type { z } from 'zod'
import { AiError } from './errors'
import type { Runtime, Tier } from '../runtime/types'

export interface Task<I, O> {
  name: string
  tier: Tier
  prompt(input: I): string
  schema: z.ZodType<O>
  check?(out: O, input: I): O
}

export async function runTask<I, O>(rt: Runtime, task: Task<I, O>, input: I, signal?: AbortSignal): Promise<O> {
  const prompt = task.prompt(input)
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await rt.ai.json(task.name, prompt, { tier: task.tier, signal })
    const parsed = task.schema.safeParse(raw)
    if (parsed.success) return task.check ? task.check(parsed.data, input) : parsed.data
  }
  throw new AiError('failed', `${task.name}: answer did not match the expected shape`)
}
