import type { CoachRead } from '../model/types'
import type { TurnRequest } from './chat'
import type { ToolGroup } from './tools'

// What a coach may read (PRD v2.5 6.2, #522), enforced by code: a turn's request and its tools get only the data the
// coach's `reads` names, and a tool group is offered only when the coach may read all it works on. A charter can't
// change this: it is words, and this is code.

/** The data each tool group works on. The browser group reads only what the person pasted or pointed to. */
export const GROUP_READS: Record<ToolGroup, readonly CoachRead[]> = {
  profile: ['profile'],
  jobs: ['jobs'],
  fit: ['profile', 'jobs'],
  resume: ['profile'],
  interview: ['profile'],
  network: ['network'],
  learn: ['learning'],
  offers: ['offers'],
  plans: ['jobs'],
  drafts: ['profile', 'jobs'],
  browser: []
}

/** True when a coach that reads `reads` (every kind when not set) may have this group. */
export const mayRead = (group: ToolGroup, reads?: readonly CoachRead[]): boolean =>
  !reads || GROUP_READS[group].every((r) => reads.includes(r))

/**
 * The turn as a coach that reads only `coach.reads` sees it: the profile digest, the job, the brief, the state summary
 * and every tool read from data it may read, and nothing else. A coach without `reads` sees everything it did before.
 */
export function withReads(req: TurnRequest): TurnRequest {
  const reads = req.coach.reads
  if (!reads) return req
  const [profile, jobs, network, learning, offers] = (
    ['profile', 'jobs', 'network', 'learning', 'offers'] as const
  ).map((r) => reads.includes(r))
  const t = req.tools
  const records = profile ? req.records : []
  const ids = new Set(records.map((r) => r.id))
  const { linkedin, ...rest } = t
  // A summary given in is left out: the loop builds it again from what the coach may read.
  const { job, state: _state, ...turn } = req
  void _state
  return {
    ...turn,
    ...(jobs && job ? { job } : {}),
    records,
    direction: profile ? req.direction : null,
    ...(req.brief
      ? {
          brief: {
            ...(jobs && req.brief.targetId ? { targetId: req.brief.targetId } : {}),
            recordIds: req.brief.recordIds.filter((id) => ids.has(id))
          }
        }
      : {}),
    tools: {
      ...rest,
      ...(profile && linkedin ? { linkedin } : {}),
      records: profile ? t.records : [],
      direction: profile ? t.direction : null,
      answers: profile ? t.answers : [],
      breaks: profile ? t.breaks : [],
      resumes: profile ? t.resumes : [],
      stories: profile ? (t.stories ?? []) : [],
      sources: t.sources.filter((s) => (s.kind === 'posting' ? jobs : profile)),
      targets: jobs ? t.targets : [],
      fits: jobs ? t.fits : new Map(),
      contacts: network ? t.contacts : [],
      interactions: network ? (t.interactions ?? []) : [],
      events: network ? (t.events ?? []) : [],
      plans: t.plans.filter((p) => (p.kind === 'learning' ? learning : jobs)),
      paths: learning ? (t.paths ?? []) : [],
      offers: offers ? (t.offers ?? []) : [],
      drafts: (t.drafts ?? []).filter(
        (d) => (jobs || !d.targetId) && (network || !d.contactId) && (offers || !d.offerId)
      )
    }
  }
}
