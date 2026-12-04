// The model policy table (#324): every task and tool has a row, tiers come only from it, and no model id is chosen in
// app code.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { POLICY, type PolicyName } from './policy'

const SRC = join(__dirname, '..')
const code = (dir: string) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
        .map((f) => ({ f, text: readFileSync(join(dir, f), 'utf8') }))
    : []

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

describe('the model policy table', () => {
  it('has a row for every task in ai/tasks/ and every tool in ai/tools/', () => {
    const names = [
      ...code(join(SRC, 'ai/tasks')).flatMap(({ text }) =>
        [...text.matchAll(/^\s+name: '(\w+)',$/gm)].map((m) => m[1])
      ),
      ...code(join(SRC, 'ai/tools'))
        .filter(({ f }) => f !== 'index.ts' && f !== 'types.ts')
        .flatMap(({ text }) => [...text.matchAll(/^\s+name: '(\w+)',$/gm)].map((m) => m[1]))
    ]
    expect(names.length).toBeGreaterThan(5)
    for (const n of names) expect(POLICY, `no policy row for ${n}`).toHaveProperty(n)
  })

  it('no tier is written as a literal in ai/tasks/ or ai/tools/', () => {
    for (const dir of ['ai/tasks', 'ai/tools'])
      for (const { f, text } of code(join(SRC, dir)))
        expect(text, `${dir}/${f}`).not.toMatch(/\btier:\s*['"](?:quick|default|complex)['"]/)
  })

  it('no model id appears in app/src outside src/test/', () => {
    const files = walk(SRC).filter(
      (p) => /\.(ts|tsx)$/.test(p) && !p.includes(`${join(SRC, 'test')}/`) && !p.endsWith('policy.test.ts')
    )
    for (const p of files) expect(readFileSync(p, 'utf8'), p).not.toMatch(/claude-(?:opus|sonnet|haiku)/)
  })

  it('keeps today’s tiers', () => {
    const today: Record<string, string> = {
      readResume: 'default',
      readLink: 'default',
      readPosting: 'default',
      assessFit: 'complex',
      writeResume: 'complex',
      writeLinkedInEdits: 'complex',
      chatTurn: 'default',
      secondOpinion: 'quick'
    }
    for (const [n, t] of Object.entries(today)) expect(POLICY[n as PolicyName].tier, n).toBe(t)
  })

  it('every row names its evidence, or says "none yet"', () => {
    for (const [n, row] of Object.entries(POLICY)) expect(row.evidence.trim(), n).not.toBe('')
  })
})
