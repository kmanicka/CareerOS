import type { Repo } from '../repo'
import { INTERVIEWERS, type Block, type Conversation, type Message, type ReplyId } from '../types'

// Migration step `4-conversations` (docs/specs/model.md, #510): conversations from before 2.5 lose what 2.5 deleted
// (#505, #506, #507), so what is stored is what the app draws. Nothing the person wrote changes.

/** The welcome answers Getting started offers in 2.5 (features/chat/engine.ts, MOODS). */
const WELCOME: ReplyId[] = ['mood-laid-off', 'mood-working', 'mood-new', 'mood-other', 'mood-hard']
const isWhere = (id: string) => id.startsWith('where-')
/** A replies block with nothing picked. */
const unpicked = (b: Extract<Block, { kind: 'replies' }>): Block => {
  const { picked: _picked, ...rest } = b
  return rest
}
/** "Where are you searching? I ask once. …", the question the where-* buttons answered (#505). */
const isWhereQuestion = (text: string) => text.startsWith('Where are you searching?')

/** The message without its where-* buttons and the question they answered; null when nothing is left of it. */
function withoutWhere(m: Message): Message | null {
  const blocks = m.blocks.flatMap((b): Block[] => {
    if (b.kind === 'replies' && b.options.some(isWhere)) {
      const options = b.options.filter((id) => !isWhere(id))
      const kept = { ...b, options }
      return !options.length ? [] : b.picked && isWhere(b.picked) ? [unpicked(kept)] : [kept]
    }
    if (b.kind !== 'sentences' || !b.items.some((i) => isWhereQuestion(i.text))) return [b]
    const items = b.items.filter((i) => !isWhereQuestion(i.text))
    return items.length ? [{ ...b, items }] : []
  })
  return blocks.length ? { ...m, blocks } : null
}

/** A welcome no one answered offers the 2.5 answers; a mock names an interviewer that is still there. */
function tidyBlock(b: Block): Block {
  if (b.kind === 'replies' && !b.picked && b.options.some((id) => id.startsWith('mood-')))
    return { ...b, options: WELCOME }
  if (b.kind === 'card' && b.card.type === 'mock' && !INTERVIEWERS.includes(b.card.interviewer))
    return { ...b, card: { ...b.card, interviewer: 'startup-cto' } }
  return b
}

/**
 * The conversation as 2.5 draws it, or null when nothing changes. Where-* buttons and their question go. A Getting
 * started that stopped at that question, unanswered as its last message, goes back one step: the question goes and
 * the welcome answer is unpicked, so the person picks again and Getting started goes on from there. A mock with an
 * interviewer 2.5 deleted is the startup CTO's, as a file from before it reads (model/schemas.ts).
 */
export function tidyConversation(conv: Conversation): Conversation | null {
  let messages = conv.messages
  const stopped = messages.at(-1)?.blocks.some((b) => b.kind === 'replies' && !b.picked && b.options.some(isWhere))
  const welcomed = (m: Message) => m.blocks.some((b) => b.kind === 'replies' && b.picked?.startsWith('mood-'))
  const w = stopped ? messages.map(welcomed).lastIndexOf(true) : -1
  if (w >= 0)
    messages = messages
      .slice(0, -1)
      .map((m, i) => (i !== w ? m : { ...m, blocks: m.blocks.map((b) => (b.kind === 'replies' ? unpicked(b) : b)) }))
  messages = messages.flatMap((m) => {
    const kept = withoutWhere(m)
    return kept ? [{ ...kept, blocks: kept.blocks.map(tidyBlock) }] : []
  })
  return JSON.stringify(messages) !== JSON.stringify(conv.messages) ? { ...conv, messages } : null
}

/** The step: every conversation, saved only when it changes. At most MAX_CONVERSATIONS heads, under one read. */
export async function tidyConversations(repo: Repo): Promise<void> {
  for (const head of await repo.chats.list()) {
    const conv = await repo.chats.get(head.id)
    const next = conv && tidyConversation(conv)
    if (next) await repo.chats.save(next)
  }
}
