import type { Id, Rec } from '../../model/types'
import { recordText } from '../checks'

// The posting's wording is not evidence. Text Claude writes may use a content word from a job's requirements
// only where a record it rests on (or its position) has that word too. Shared by resume lines and LinkedIn edits.

// Words too generic to count as the posting's wording. Compared by their first five letters.
const GENERIC = [
  'product',
  'manager',
  'management',
  'experience',
  'working',
  'across',
  'teams',
  'customer',
  'customers',
  'business',
  'company',
  'including',
  'strong',
  'ability',
  'skills',
  'years',
  'level',
  'roles',
  'senior',
  'other',
  'their',
  'about',
  'which',
  'would',
  'these',
  'those'
]
const stem = (w: string) => w.slice(0, 5)
const stems = (text: string): Set<string> =>
  new Set(
    [
      ...text
        .normalize('NFKC')
        .toLowerCase()
        .matchAll(/\p{L}{5,}/gu)
    ].map((m) => stem(m[0]))
  )
const GENERIC_STEMS = new Set(GENERIC.map(stem))

/**
 * A test for a piece of text: the first word of the posting's wording it uses where none of the records it rests on has
 * it, or undefined when there is none.
 */
export function postingEcho(
  requirements: string[],
  byId: Map<Id, Rec>
): (text: { text: string; restsOn: Id[]; positionId?: Id }) => string | undefined {
  const postingStems = [...stems(requirements.join('\n'))].filter((t) => !GENERIC_STEMS.has(t))
  return (line) => {
    const mine = [...line.restsOn, ...(line.positionId ? [line.positionId] : [])].flatMap((id) => {
      const r = byId.get(id)
      return r ? [recordText(r)] : []
    })
    const have = stems(mine.join('\n'))
    const echo = postingStems.find((t) => !have.has(t) && stems(line.text).has(t))
    if (!echo) return undefined
    const words = [...line.text.normalize('NFKC').matchAll(/\p{L}{5,}/gu)].map((m) => m[0])
    return words.find((w) => stem(w.toLowerCase()) === echo) ?? echo
  }
}
