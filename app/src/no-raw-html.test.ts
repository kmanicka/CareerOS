import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = fileURLToPath(import.meta.url)
const root = resolve(here, '..')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}

describe('no raw html', () => {
  it('no source file sets markup from a string', () => {
    const list = files(root).filter((p) => p !== here)
    expect(list.length).toBeGreaterThan(0)
    const bad = list.filter((p) => {
      const s = readFileSync(p, 'utf8')
      return s.includes('dangerouslySetInnerHTML') || s.includes('.innerHTML')
    })
    expect(bad).toEqual([])
  })
})
