import { AiError } from '../../ai/errors'
import { runTask } from '../../ai/task'
import { route } from '../../ai/tasks/route'
import type { Message, ReplyId } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { BY_HAND, REPLY_WORDS, ROUTE_OFFER } from './copy'
import { guidedEngine, type EngineContext, type Turn } from './engine'

// The quick-tier router in the chat feature (#333). With the chat flag on, a typed message the guided engine can't
// understand (its by-hand reply, `BY_HAND`) goes to the router: the person's own words only, never
// pasted text, and a crisis or distress message never gets this far. A known action is answered by the guided engine,
// so its reply is the same template text; one that reads a link or calls Claude is offered as its button instead.

/** The actions the router may pick, beyond this conversation's suggestions. */
const ROUTABLE: ReplyId[] = [
  'look-at-job',
  'add-resume',
  'what-can-you-do',
  'learn-first',
  'skill-map',
  'shortlist',
  'roles-fit',
  'see-flags',
  'draft-note',
  'open-profile',
  'open-jobs',
  'add-break',
  'add-credential',
  'my-pitch',
  'screen-prep',
  'see-routes',
  'explain-break'
]
/** Actions that read a link or a file or call Claude: offered as a button, never run by the router. */
const OFFER_ONLY = new Set<ReplyId>([
  'add-resume',
  'read-job',
  'read-page',
  'read-as-job',
  'add-to-profile',
  'read-jobs'
])

/** True for the guided engine's honest fixed reply to words it can't understand: the only turn the router replaces. */
export function notUnderstood(turn: Turn): boolean {
  if (turn.kind !== 'say') return false
  const first = turn.blocks[0]
  return first?.kind === 'sentences' && first.items[0]?.text === BY_HAND
}

/** The person's own typed words in a message, never its pasted blocks. */
const ownWords = (m: Message) =>
  m.blocks
    .flatMap((b) => (b.kind === 'words' ? [b.text] : []))
    .join(' ')
    .trim()

/**
 * Routes a message the engine didn't understand: the guided engine's answer to the action the router picks, an offer
 * button for an action that reads or calls Claude, or the engine's own fixed reply on "none" or any error.
 */
export async function routed(
  rt: Runtime,
  message: Message,
  fixed: Turn,
  ctx: EngineContext
): Promise<{ turn: Turn; unavailable?: true; none?: true }> {
  const words = ownWords(message)
  if (!words || message.blocks.some((b) => b.kind === 'pasted')) return { turn: fixed }
  const offered = [...new Set([...guidedEngine.suggestions(ctx), ...ROUTABLE])]
  let action: string
  try {
    const out = await runTask(rt, route, {
      words,
      offered: offered.map((id) => ({ id, words: REPLY_WORDS[id] })),
      jobs: [...(ctx.targets?.values() ?? [])].map((t) => ({ id: t.id, name: `${t.role} at ${t.company}` }))
    })
    action = out.action
  } catch (e) {
    // Claude went away mid-conversation: this turn is the guided answer, and the store says so (#334).
    return e instanceof AiError && e.code === 'unavailable' ? { turn: fixed, unavailable: true } : { turn: fixed }
  }
  // Nothing offered fits: with chat on, the coach answers in its own words (#335).
  if (action === 'none' || !offered.includes(action as ReplyId)) return { turn: fixed, none: true }
  const id = action as ReplyId
  if (OFFER_ONLY.has(id))
    return {
      turn: {
        kind: 'say',
        blocks: [
          { kind: 'sentences', items: [{ text: ROUTE_OFFER, facts: [] }], leftOut: [], checkedAgainst: [] },
          { kind: 'replies', options: [id] }
        ]
      }
    }
  return { turn: guidedEngine.pick(id, undefined, ctx) }
}
