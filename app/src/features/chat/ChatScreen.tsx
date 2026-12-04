import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from 'zustand'
import {
  Banner,
  Button,
  Composer,
  Empty,
  Field,
  StatusLine,
  Suggestions,
  Switch,
  KeyboardMap,
  MenuItem,
  announce,
  focusSoon,
  useLayout,
  useToast
} from '../../ui'
import {
  BREAK_STARTED,
  KEYMAP,
  KEYMAP_CLOSE,
  KEYMAP_TITLE,
  PICKED_UP,
  PICK_UP_AGAIN,
  QUIET_NOW_OFF,
  QUIET_NOW_ON,
  QUIET_OFF,
  QUIET_ON,
  TAKE_A_BREAK
} from '../messages'
import type { Repo } from '../../model/repo'
import type { CoachId, Conversation, Id, Message, ReplyId } from '../../model/types'
import { jobVerdict } from '../../domain/dealBreakers'
import type { Runtime } from '../../runtime/types'
import { DIAGNOSTICS_HASH, chatHash, jobChatHash, navigate, redirect } from '../../router'
import { titleOf } from '../../domain/targets'
import { labelOf } from '../../domain/labels'
import { TargetScreen } from '../fit'
import { useCanvas } from '../canvas'
import { LoadFailed } from '../LoadFailed'
import { SaveError } from '../SaveError'
import { createChatStore } from './chatStore'
import { coachOf, enabledCoaches } from './coaches'
import {
  ATTACH,
  CANCEL,
  CHECKED_TITLE,
  CONVERSATION,
  FILE_INPUT,
  GONE,
  HINT,
  HINT_CTRL,
  JOB_GONE,
  MESSAGE,
  NEW_CONVERSATION,
  PLACEHOLDER,
  RENAME_LABEL,
  REPLY_WORDS,
  SAVE,
  SEND,
  SENSITIVE_LINE,
  SENSITIVE_LINE_CHAT,
  SENSITIVE_WORDS,
  SHOW_CHECKS,
  HIDE_CHECKS,
  START_ONE,
  STOP,
  UNDO,
  confirmedInChat,
  SUGGESTIONS,
  DELETE,
  DELETE_A_MESSAGE,
  DONE_DELETING,
  MESSAGE_DELETED,
  WHAT_SURVIVES,
  YOUR_MESSAGE,
  deleteThisMessage,
  TAKES_A_MINUTE,
  GUIDED_NOTICE,
  GUIDED_NOTE,
  DONE_SO_FAR,
  SEE_DIAGNOSTICS,
  guidedWhy,
  CHIP_HELP,
  TALK_TO
} from './copy'
import { CHIP_HELP_ID } from './Chip'
import type { MessageActions } from './actions'
import { MessageView } from './MessageView'
import { drawStep, type StepEffect } from './nextSteps'
import { localDay } from '../../domain/days'
import { ChecksPanel, CoachInfo } from './Panels'
import { ConversationMenu } from './ConversationMenu'
import { splitDraft } from './paste'
import './chat.css'

/**
 * A conversation with the coaches (docs/specs/chat.md). `id` names a stored conversation; without it this is a new
 * one, saved with the first thing the person does. `onWrite` tells it when anything is saved elsewhere, so the fact
 * chips show what is stored now.
 */
/**
 * The first Skip in this conversation, as `messageId:targetId`, whether a Fit read card or a batch: it shows the skip
 * line in full, and later Skips fold it (PRD principle 5).
 */
function firstSkipIn(
  conv: Conversation,
  s: Pick<MessageActions, 'targets' | 'fits' | 'records' | 'answers' | 'direction' | 'today'>
): string | null {
  const skip = (id: Id) => {
    const t = s.targets.get(id)
    return !!t && jobVerdict(t, s.fits.get(id), s.records, s.answers, s.direction, s.today).verdict === 'skip'
  }
  for (const m of conv.messages)
    for (const b of m.blocks) {
      if (b.kind !== 'card') continue
      if (b.card.type === 'fit' && skip(b.card.targetId)) return `${m.id}:${b.card.targetId}`
      if (b.card.type === 'batch' && b.card.targetIds.some(skip)) return `${m.id}:batch`
      if (b.card.type === 'shortlist' && [...s.targets.values()].some((t) => t.status === 'To apply' && skip(t.id)))
        return `${m.id}:shortlist`
    }
  return null
}

export function ChatScreen({
  repo,
  rt,
  id,
  coach = 'career',
  start = false,
  job,
  readFit,
  draftFollowUp,
  showFlags,
  draftReferral,
  noteTo,
  onWrite
}: {
  repo: Repo
  rt: Runtime
  id: string | null
  coach?: CoachId
  /** Getting started, the first run (`#/start`). */
  start?: boolean
  /** The conversation about this job (`#/c/new?job=<id>`): opened, or started; `readFit` reads its fit once open. */
  job?: string
  readFit?: boolean
  /** With `job`: draft a follow-up once it is open (from Today). */
  draftFollowUp?: boolean
  /** With `job`: show Things a reader may ask about once it is open (from tailoring a resume). */
  showFlags?: boolean
  /** With `job`: draft the referral ask to the contact there once it is open (from Profile's contacts). */
  draftReferral?: boolean
  /** A new conversation that drafts a note about the search to this contact once it is open (This week, #526). */
  noteTo?: string
  onWrite?: (listener: () => void) => () => void
}) {
  // A new conversation that has just been saved keeps its store when the address changes to name it.
  const key = start ? 'start' : (id ?? (job ? `job:${job}` : `new:${coach}${noteTo ? `:${noteTo}` : ''}`))
  const composer = useRef<HTMLTextAreaElement>(null)
  const make = () => ({
    key,
    store: createChatStore(repo, rt, {
      id,
      coach,
      start,
      job: id ? undefined : job,
      fitOnOpen: readFit,
      followUpOnOpen: draftFollowUp,
      flagsOnOpen: showFlags,
      referralOnOpen: draftReferral,
      noteOnOpen: id ? undefined : noteTo,
      onCreated: (made) => redirect(chatHash(made)),
      go: navigate,
      focus: () => composer.current?.focus()
    })
  })
  const [held, setHeld] = useState(make)
  // The same conversation under its new address keeps its store, now known by that address, so a later #/c/new (or
  // #/c/new?job=…) is a new key and gets a new store: a fresh conversation, or the job's own one.
  if (held.key !== key) setHeld(held.store.getState().conv?.id === id && id !== null ? { ...held, key } : make())
  const store = held.store
  const s = useStore(store)
  const canvas = useCanvas()
  const toast = useToast()
  const narrow = useLayout() === 'narrow'
  const [draft, setDraft] = useState('')
  const pasted = useRef<string[]>([])
  const [renaming, setRenaming] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [today] = useState(() => new Date())
  const file = useRef<HTMLInputElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLElement>(null)
  // Rename swaps the title for a field and back: focus goes to the field, then back to the menu's button.
  const startRename = (title: string) => {
    setRenaming(title)
    // After the menu has given focus back to its button, which the field then replaces.
    setTimeout(() => focusSoon(() => head.current?.querySelector('input')), 0)
  }
  const endRename = () => {
    setRenaming(null)
    focusSoon(() => head.current?.querySelector<HTMLElement>('[aria-haspopup="menu"]'))
  }

  useEffect(() => {
    void store.getState().load()
  }, [store])
  useEffect(() => onWrite?.(() => void store.getState().reloadRecords()), [onWrite, store])

  const conv = s.conv
  const count = conv?.messages.length ?? 0
  const step = s.step
  // The log follows the newest message and the status line, unless the person has scrolled up to read: then it
  // stays where they are. Sending a message brings them back to the bottom.
  const follow = useRef(true)
  const last = conv?.messages.at(-1)
  useEffect(() => {
    const el = log.current
    if (!el || !(count || step)) return
    if (last?.from === 'person') follow.current = true
    if (follow.current) el.scrollTop = el.scrollHeight
  }, [count, step, last])

  // The keyboard map (PRD 12.1, #215): move between messages and cards, reach the box, hear the latest again.
  const lastWords = useRef<() => string>(() => '')
  const [keymap, setKeymap] = useState(false)
  // Choosing a message to delete (PRD 6.7): each message gets its own Delete until Done.
  const [pruning, setPruning] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault()
        setKeymap(true)
        return
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return
      const root = log.current
      if (!root) return
      const go = (el: Element | undefined, toHeading = true) => {
        if (!(el instanceof HTMLElement)) return
        const target = (toHeading && el.querySelector<HTMLElement>('h2, h3, h4')) || el
        if (!target.hasAttribute('tabindex')) target.tabIndex = -1
        target.focus()
        target.scrollIntoView?.({ block: 'nearest' })
      }
      const cards = [...root.querySelectorAll('.ui-card')]
      const msgs = [...root.querySelectorAll('.ui-coach-msg, .ui-user-msg')]
      const at = cards.findIndex((c) => c.contains(document.activeElement))
      const handled: Record<string, () => void> = {
        // The message itself, never a card heading inside it (#463).
        KeyL: () => go(msgs.at(-1), false),
        KeyC: () => go(cards.at(-1)),
        KeyN: () => go(cards[at < 0 ? 0 : Math.min(at + 1, cards.length - 1)]),
        KeyP: () => go(cards[at < 0 ? cards.length - 1 : Math.max(at - 1, 0)]),
        KeyM: () => composer.current?.focus(),
        // The reply's words, sentence by sentence, without the tags' text (#463).
        KeyR: () => {
          const said = lastWords.current()
          if (said) announce(said)
        }
      }
      const run = handled[e.code]
      if (run) {
        e.preventDefault()
        run()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const byId = useMemo(() => new Map(s.records.map((r) => [r.id, r])), [s.records])
  // What Alt+R says: the latest coach reply's sentences, joined with spaces, as they are now (#463).
  lastWords.current = () => {
    const m = [...(s.conv?.messages ?? [])].reverse().find((x) => x.from === 'coach')
    if (!m) return ''
    return m.blocks.flatMap((b) => (b.kind === 'sentences' ? b.items.map((i) => i.text) : [])).join(' ')
  }
  /** Stop keeps the person in the box they were typing in, since the Stop button goes away (#463). */
  const stop = () => {
    s.stop()
    focusSoon(() => composer.current)
  }
  const welcome = conv && !s.saved && !conv.messages.length ? s.welcome() : []

  if (s.loadError) return <LoadFailed onRetry={() => void s.load()} />
  if (s.missing || s.missingJob)
    return (
      <div className="page">
        <Empty
          title={s.missingJob ? JOB_GONE : GONE}
          action={
            <Button variant="primary" onClick={() => navigate('#/c/new')}>
              {START_ONE}
            </Button>
          }
        />
      </div>
    )

  if (!s.loaded || !conv) return null

  const busy = s.busy || s.step !== null
  // "Add my resume" opens the file picker at once, while the press still counts as the person's own.
  const choose = (reply: ReplyId) => {
    if (reply === 'add-resume' && !busy) file.current?.click()
  }
  const a: MessageActions = {
    byId,
    firstSkip: firstSkipIn(conv, { ...s, today }),
    latestReplies: [...conv.messages].reverse().find((m) => m.blocks.some((b) => b.kind === 'replies'))?.id ?? null,
    records: s.records,
    breaks: s.breaks,
    sources: s.sources,
    sourceKinds: s.sourceKinds,
    direction: s.direction,
    noticePeriod: s.noticePeriod,
    busy,
    onFact: (fid) => canvas?.open({ kind: 'fact', id: fid }),
    onChecks: (ids) =>
      canvas?.open({
        kind: 'panel',
        title: CHECKED_TITLE,
        body: <ChecksPanel ids={ids} byId={byId} onFact={(fid) => canvas.open({ kind: 'fact', id: fid })} />
      }),
    onCoach: (m) => {
      const c = coachOf(m.coach)
      canvas?.open({ kind: 'panel', title: c.name, body: <CoachInfo coach={c} /> })
    },
    quiet: s.quiet,
    onRetry: (mid) => void s.retry(mid),
    onOpenText: (title, text) =>
      canvas?.open({ kind: 'panel', title, body: <div className="chat-open-text">{text}</div> }),
    onPick: (mid, reply) => {
      choose(reply)
      void s.pick(mid, reply)
    },
    onAsk: (reply) => {
      choose(reply)
      void s.ask(reply)
    },
    lastMessage: conv.messages.at(-1)?.id ?? null,
    onNext: (mid, i) => {
      const block = conv.messages.find((m) => m.id === mid)?.blocks.find((b) => b.kind === 'next')
      const step = block?.kind === 'next' ? block.steps[i] : undefined
      const drawn = step && drawStep(step, { targets: s.targets, byId })
      if (!drawn || busy) return
      // "Add your resume" opens the file picker at once, while the press still counts as the person's own.
      if (drawn.effect.do === 'ask') choose(drawn.effect.reply)
      void s.pickNext(mid, i).then((ok) => {
        if (ok) runStep(drawn.effect)
      })
    },
    onGo: navigate,
    onConfirm: (ids) =>
      void s.confirmFacts(ids).then((ok) => {
        // Confirming in the conversation can be undone, and changed later on Profile (#197).
        const one = ids.length === 1 ? byId.get(ids[0]) : undefined
        if (ok)
          toast.show(confirmedInChat(ids.length, one && labelOf(one)), {
            label: UNDO,
            run: () => void s.bringBack(ids)
          })
      }),
    onReject: (fid) => void s.rejectFact(fid),
    onBringBack: (ids) => void s.bringBack(ids),
    onPlan: (mid, item, done) => void s.setPlanItem(mid, item, done),
    onSafe: (mid) => void s.dismissWellbeing(mid),
    onDirection: (d) => s.saveDirection(d),
    targets: s.targets,
    fits: s.fits,
    answers: s.answers,
    today,
    jobId: conv.topic.kind === 'job' ? conv.topic.targetId : null,
    undoable: s.undoable,
    onReadFit: (tid) => void s.readFit(tid),
    onAnswer: (mid, tid, check, k, ans) => void s.answer(mid, tid, check, k, ans),
    onWorkAnswer: (check, ans) => void s.keepWorkAnswer(check, ans),
    onGapAnswer: (tid, rid, ans, roles) => void s.gapAnswer(tid, rid, ans, roles),
    onOpenJob: (tid) => {
      const t = s.targets.get(tid)
      if (!t) return
      if (!canvas) return navigate(`#/targets/${encodeURIComponent(tid)}`)
      canvas.open({
        kind: 'panel',
        title: titleOf(t),
        body: <TargetScreen key={tid} repo={repo} rt={rt} targetId={tid} inPanel />
      })
    },
    onTalk: (tid) => navigate(jobChatHash(tid)),
    onTailor: (tid) => navigate(`#/targets/${encodeURIComponent(tid)}`),
    onRemoveJob: (tid) => void s.removeJob(tid),
    onUndoRemove: (tid) => void s.undoRemove(tid),
    runs: s.runs,
    onContinueRun: (rid) => void s.continueRun(rid),
    onLeaveRun: (rid) => void s.leaveRun(rid),
    onHandover: (mid, choice) => void s.handover(mid, choice),
    onGap: (action, k) => void s.gapAction(action, k),
    onSaveBridge: (mid, text) => s.saveBridge(mid, text),
    onDismissBridge: (mid) => void s.dismissBridge(mid),
    onBridgeRole: (mid, id) => void s.bridgeRole(mid, id),
    onDismissBridgeOffer: (mid) => void s.dismissBridgeOffer(mid),
    onAimFor: (mid, title) => s.aimFor(mid, title),
    onDismissRoles: (mid) => void s.dismissRoles(mid),
    onPlanStep: (mid, i, done) => void s.setPlanStep(mid, i, done),
    onRemovePlan: (mid, removed) => void s.removePlan(mid, removed),
    onPathStep: (pid, step, done) => void s.setPathStep(pid, step, done),
    paths: s.paths,
    contacts: s.contacts,
    plans: s.plans,
    drafts: s.drafts,
    removedContacts: s.removedContacts,
    onAddContact: (mid, f) => s.addContact(mid, f),
    removedFacts: s.removedFacts,
    onAddCredential: (mid, v) => s.addCredential(mid, v),
    onDismissCredential: (mid) => void s.dismissCredential(mid),
    onRemoveCredential: (rid) => void s.removeCredential(rid),
    onUndoCredential: (rid) => void s.undoRemoveCredential(rid),
    onOfferAliases: (rid) => void s.offerAliases(rid),
    onAliases: (rid, list) => s.setAliases(rid, list),
    removedBreaks: s.removedBreaks,
    onAddBreak: (mid, f) => s.addBreak(mid, f),
    stories: s.stories,
    onSaveStory: (mid) => s.saveStory(mid),
    onEditStory: (sid, parts) => s.editStory(sid, parts),
    onRemoveStory: (mid) => void s.removeStory(mid),
    onUndoRemoveStory: (mid) => void s.undoRemoveStory(mid),
    onMockAnswer: (mid, i, text) => s.answerMock(mid, i, text),
    onMockStop: (mid) => void s.stopMock(mid),
    onPrepStory: (tid, rid) => void s.prepStory(tid, rid),
    onPrepPractise: (tid, who) => void s.prepPractise(tid, who),
    onSaveFirst90: (mid) => s.saveFirst90(mid),
    onFirst90Step: (mid, step, done) => void s.setFirst90Step(mid, step, done),
    onOutreachMark: (mid, step, as, on) => s.outreachMark(mid, step, as, on),
    onOutreachDraft: (mid, step) => void s.outreachDraft(mid, step),
    offers: s.offers,
    onSaveOffer: (mid, f) => s.saveOffer(mid, f),
    onDismissOffer: (mid) => void s.dismissOffer(mid),
    onOfferForm: (oid) => void s.offerForm(oid),
    onRemoveOffer: (oid) => void s.removeOffer(oid),
    onUndoRemoveOffer: (oid) => void s.undoRemoveOffer(oid),
    onUpdateBreak: (bid, f) => s.updateBreak(bid, f),
    onDismissBreak: (mid) => void s.dismissBreak(mid),
    onRemoveBreak: (bid) => void s.removeBreak(bid),
    onUndoBreak: (bid) => void s.undoRemoveBreak(bid),
    onUpdateContact: (cid, f) => s.updateContact(cid, f),
    onRemoveContact: (cid) => void s.removeContact(cid),
    onUndoContact: (cid) => void s.undoRemoveContact(cid),
    onDismissContact: (mid) => void s.dismissContact(mid),
    onLogInteraction: (mid) => s.logInteraction(mid),
    onDismissInteraction: (mid) => void s.dismissInteraction(mid),
    onLeaveOut: (mid, k) => void s.leaveOut(mid, k),
    onEditDraft: (mid, text) => void s.editDraft(mid, text),
    onAnswerDraft: (mid, field, v) => void s.answerDraft(mid, field, v),
    onDraftCopied: (mid) => void s.draftCopied(mid),
    onFlagNote: (mid, k, text) => void s.saveFlagNote(mid, k, text),
    onPanel: (t, body) => canvas?.open({ kind: 'panel', title: t, body })
  }
  const shown: Message[] =
    s.saved || conv.messages.length
      ? conv.messages
      : [{ id: 'welcome', at: conv.createdAt, from: 'coach', coach: conv.coach, blocks: welcome }]
  // The first coach reply with fact tags says once what they are (#461).
  const firstTagged = shown.find(
    (m) => m.from === 'coach' && m.blocks.some((b) => b.kind === 'sentences' && b.items.some((i) => i.facts.length))
  )?.id
  // A new conversation, not yet saved and not Getting started: its coach can still be chosen (#352).
  const fresh = !s.saved && !conv.messages.length && !start && conv.topic.kind !== 'job'
  const starters = coachOf(conv.coach).starters
  const spoke = [...new Set(conv.messages.flatMap((m) => (m.from === 'coach' ? [m.coach] : [])))]
  const names = (spoke.length ? spoke : [conv.coach]).map((c) => coachOf(c).name).join(' · ')
  const title = s.saved || start ? conv.title : NEW_CONVERSATION

  /** What a next step does once its list is locked (#516). */
  const runStep = (e: StepEffect) => {
    switch (e.do) {
      case 'open-job':
        return a.onOpenJob(e.targetId)
      case 'read-fit':
        return a.onReadFit(e.targetId)
      case 'talk':
        return a.onTalk(e.targetId)
      case 'fact':
        return a.onFact(e.id)
      case 'ask':
        return void s.ask(e.reply)
      case 'say':
        // Sent as its own message: whatever the person has in the box stays there.
        return void s.send([{ kind: 'words', text: e.words }])
      case 'break':
        announce(BREAK_STARTED)
        return void s.setBreak(localDay(today))
      case 'chat':
        return void s.handOff(e.prompt)
    }
  }

  const send = async (text: string) => {
    const blocks = splitDraft(text, pasted.current)
    const ok = await s.send(blocks)
    if (ok) {
      setDraft('')
      pasted.current = []
    }
  }

  const checksInMenu = narrow && s.saved
  return (
    <div
      className={`chat${dragging ? ' is-dropping' : ''}`}
      data-checks={s.showChecks ? 'on' : 'off'}
      data-coach={conv.coach}
      // A file dropped anywhere on the conversation is read like one attached with the paperclip.
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={(e) => {
        const f = e.dataTransfer.files[0]
        setDragging(false)
        if (!f) return
        e.preventDefault()
        if (!busy) void s.attach(f)
      }}
    >
      <header className="chat-head" ref={head}>
        <div className="chat-title">
          {renaming === null ? (
            <>
              <h1 className="type-display">{title}</h1>
              <p className="chat-sub">{names}</p>
            </>
          ) : (
            <form
              className="chat-rename"
              onSubmit={async (e) => {
                e.preventDefault()
                if (await s.rename(renaming)) endRename()
              }}
            >
              <Field label={RENAME_LABEL} value={renaming} onChange={setRenaming} />
              <Button type="submit" variant="primary" size="sm">
                {SAVE}
              </Button>
              <Button size="sm" onClick={endRename}>
                {CANCEL}
              </Button>
            </form>
          )}
        </div>
        {renaming === null && s.saved && (
          <ConversationMenu
            repo={repo}
            conv={conv}
            disabled={busy}
            onRename={() => startRename(conv.title)}
            // On a phone, Show checks moves into this menu so the header keeps room for the title (#200).
            extra={
              <>
                {checksInMenu && (
                  <MenuItem onSelect={() => void s.setShowChecks(!s.showChecks)}>
                    {s.showChecks ? HIDE_CHECKS : SHOW_CHECKS}
                  </MenuItem>
                )}
                {s.saved && conv.messages.length > 0 && (
                  <MenuItem onSelect={() => setPruning(true)}>{DELETE_A_MESSAGE}</MenuItem>
                )}
                {/* Pace (#343): the same choices as Settings. */}
                <MenuItem
                  onSelect={() => {
                    announce(s.quiet ? QUIET_NOW_OFF : QUIET_NOW_ON)
                    void s.setQuiet(!s.quiet)
                  }}
                >
                  {s.quiet ? QUIET_OFF : QUIET_ON}
                </MenuItem>
                <MenuItem
                  onSelect={() => {
                    announce(s.onBreak ? PICKED_UP : BREAK_STARTED)
                    void s.setBreak(s.onBreak ? null : 'open')
                  }}
                >
                  {s.onBreak ? PICK_UP_AGAIN : TAKE_A_BREAK}
                </MenuItem>
              </>
            }
          />
        )}
        {!checksInMenu && (
          <div className="chat-checks">
            <Switch title={SHOW_CHECKS} checked={s.showChecks} onChange={(on) => void s.setShowChecks(on)} />
          </div>
        )}
      </header>

      {keymap && (
        <KeyboardMap title={KEYMAP_TITLE} closeLabel={KEYMAP_CLOSE} items={KEYMAP} onClose={() => setKeymap(false)} />
      )}
      <div
        className="chat-log"
        ref={log}
        role="log"
        // Heard as it arrives (#345), each checked sentence was said once as it came: the finished message is added with
        // the log quiet, so it isn't said a second time. Otherwise the log says the whole message once, as it is added.
        aria-live={s.hushed || (s.silent && last?.id === s.silent) ? 'off' : 'polite'}
        // While Claude writes, the log waits: the reply is announced once, when it ends (#345).
        aria-busy={s.live !== null || undefined}
        aria-label={CONVERSATION}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
      >
        <div className="chat-col">
          <p id={CHIP_HELP_ID} hidden>
            {CHIP_HELP}
          </p>
          {s.modeNotice && (
            // Where Claude can't write here, a quiet note opens the conversation: what is off, why, and where to see more.
            <Banner>
              {GUIDED_NOTE}
              {s.modeWhy && ` ${guidedWhy(s.modeWhy)}`} <a href={DIAGNOSTICS_HASH}>{SEE_DIAGNOSTICS}</a>
            </Banner>
          )}
          {shown.map((m) => (
            <div key={m.id} className={pruning ? 'chat-prune' : undefined}>
              <MessageView msg={m} a={a} explainTags={m.id === firstTagged} />
              {pruning && (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={busy}
                  aria-label={deleteThisMessage(m.from === 'person' ? YOUR_MESSAGE : coachOf(m.coach).name)}
                  onClick={async () => {
                    const gone = await s.deleteMessage(m.id)
                    if (gone) toast.show(MESSAGE_DELETED, { label: UNDO, run: () => void s.restoreMessage(gone) })
                  }}
                >
                  {DELETE}
                </Button>
              )}
            </div>
          ))}
          {pruning && (
            <div className="chat-prune-done">
              <p className="hint">{WHAT_SURVIVES}</p>
              <Button onClick={() => setPruning(false)}>{DONE_DELETING}</Button>
            </div>
          )}
          {s.live && s.live.length > 0 && conv && (
            // The draft as it streams is never read out by the log: it is said once, when stored, or sentence by
            // sentence by the announcer (#449).
            <div aria-live="off">
              <MessageView
                msg={{
                  id: 'live',
                  at: '',
                  from: 'coach',
                  coach: conv.coach,
                  blocks: [{ kind: 'sentences', items: s.live, leftOut: [], checkedAgainst: [], by: 'claude' }]
                }}
                a={a}
              />
            </div>
          )}
          {s.trail.length > 0 && (
            // What this reply has done, in the past tense (#517). The status line says each step once; this isn't read.
            <div className="chat-trail" aria-live="off">
              {DONE_SO_FAR}
              <ul>
                {s.trail.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          )}
          {s.step && (
            <StatusLine onStop={s.stoppable ? stop : undefined} stopLabel={STOP} slowHint={TAKES_A_MINUTE}>
              {s.step}
            </StatusLine>
          )}
        </div>
      </div>

      <div className="chat-foot">
        <div className="chat-col">
          <SaveError message={s.saveError} onDismiss={s.dismissSaveError} />
          {s.notice && <Banner tone="error">{s.notice}</Banner>}
          {s.modeNotice && <p className="hint">{GUIDED_NOTICE}</p>}
          {fresh && enabledCoaches().length > 1 && (
            // A new conversation can start with any coach that is on (#352); once saved, only a hand-over moves it.
            <div className="row-start chat-coach-pick" role="group" aria-label={TALK_TO}>
              {enabledCoaches().map((c) => (
                <span key={c.id} data-coach={c.id} className="chat-scope">
                  <Button
                    size="sm"
                    variant={conv.coach === c.id ? 'primary' : undefined}
                    aria-pressed={conv.coach === c.id}
                    title={c.scope}
                    onClick={() => void s.switchCoach(c.id)}
                  >
                    {c.name}
                  </Button>
                </span>
              ))}
            </div>
          )}
          <Suggestions
            label={SUGGESTIONS}
            // A break pauses the starter suggestions (#343). A 2.1 coach's starters are sent as the person's words.
            items={
              busy || s.onBreak
                ? []
                : fresh && starters.length
                  ? starters.map((t, i) => ({ id: `starter:${i}`, label: t }))
                  : s.suggestions().map((rid) => ({ id: rid, label: REPLY_WORDS[rid] }))
            }
            onPick={(rid) => {
              if (rid.startsWith('starter:')) return void send(starters[Number(rid.slice(8))])
              choose(rid as ReplyId)
              void s.ask(rid as ReplyId)
            }}
          />
          <div
            onPaste={(e) => {
              const text = e.clipboardData.getData('text/plain')
              if (text) pasted.current.push(text)
            }}
            // Text dragged into the composer is pasted material too, never the person's own words (#198).
            onDrop={(e) => {
              const text = e.dataTransfer.getData('text/plain')
              if (text && !e.dataTransfer.files.length) pasted.current.push(text)
            }}
          >
            <Composer
              ref={composer}
              label={MESSAGE}
              value={draft}
              onChange={setDraft}
              onSend={(t) => void send(t)}
              placeholder={PLACEHOLDER}
              busy={busy}
              onStop={s.stoppable ? stop : undefined}
              sendLabel={SEND}
              stopLabel={STOP}
              onAttach={() => file.current?.click()}
              attachLabel={ATTACH}
              // The sensitive-content line replaces the keys hint while the person types about a visa or health.
              hint={
                SENSITIVE_WORDS.test(draft)
                  ? s.mode === 'chat'
                    ? SENSITIVE_LINE_CHAT
                    : SENSITIVE_LINE
                  : s.sendKey === 'ctrl-enter'
                    ? HINT_CTRL
                    : HINT
              }
              sendWith={s.sendKey}
              // No coach picker in 2.0: one coach covers it all, and the picker returns with more coaches in 2.1.
            />
          </div>
          <input
            ref={file}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-label={FILE_INPUT}
            accept=".pdf,.docx,.txt,.md"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void s.attach(f)
            }}
          />
        </div>
      </div>
    </div>
  )
}
