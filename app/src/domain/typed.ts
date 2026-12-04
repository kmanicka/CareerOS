import { newId } from '../model/ids'
import type { Repo } from '../model/repo'
import type { Source } from '../model/types'

/**
 * The one source that holds what the person typed themselves (kind 'typed'), with `line` added to its text if it isn't
 * there yet, saved. A fact the person typed, on Profile or in Learn's log (#531), points at it, so its quote is always
 * in a source. `name` is the source's name when it is made.
 */
export async function typedSource(repo: Repo, line: string, name: string): Promise<Source> {
  const found = (await repo.sources.all()).find((s) => s.kind === 'typed')
  const src: Source = found ?? { id: newId('src'), kind: 'typed', name, text: '', addedAt: new Date().toISOString() }
  if (!src.text.includes(line)) src.text = src.text ? `${src.text}\n${line}` : line
  await repo.sources.put(src)
  return src
}
