import { z } from 'zod'
import { batchRead } from '../domain/batch'
import { checkBreak } from '../domain/breaks'
import { listContacts, proposeContact } from '../domain/contacts'
import { jobVerdict } from '../domain/dealBreakers'
import { draftMessage } from '../domain/drafts'
import { listFacts } from '../domain/facts'
import { firstWeekPlan } from '../domain/firstWeek'
import { recruiterFlags } from '../domain/flags'
import { gapsAcross } from '../domain/gaps'
import { getFitRead, getJob, listJobs, type JobsInput } from '../domain/jobs'
import { labelOf } from '../domain/labels'
import { privacyFacts } from '../domain/privacy'
import { proposeCredential, proposeEdit, setDirection } from '../domain/proposals'
import { suggestRoles } from '../domain/roles'
import { shortlist } from '../domain/shortlist'
import { skillMap } from '../domain/skillMap'
import { profileStatus } from '../domain/status'
import { leaveOutDates, leaveOutRecord } from '../export/resumeModel'
import { proposeBridge } from '../honesty/bridge'
import { properTerms, wordsOf } from '../honesty/checks'
import { gateDraft } from '../honesty/draftGate'
import { explainLine } from '../honesty/resumeLines'
import { rolesThatFit, suggestionsFor } from '../honesty/wordmap'
import {
  CareerBreakSchema,
  ContactSchema,
  DirectionSchema,
  EligibilitySchema,
  FitReadSchema,
  LeaveOutSchema,
  RecSchema,
  SourceSchema,
  TargetSchema
} from '../model/schemas'
import {
  BREAK_LABELS,
  FIRST_WEEK_ITEMS,
  type DraftRec,
  type Id,
  type Rec,
  type ResumeDoc,
  type Target
} from '../model/types'
import type { Runtime } from '../runtime/types'
import { runTask, type Task } from '../ai/task'
import { assessFit } from '../ai/tasks/assessFit'
import { readLink } from '../ai/tasks/readLink'
import { readPosting } from '../ai/tasks/readPosting'
import { readResume } from '../ai/tasks/readResume'
import { writeLinkedInEdits } from '../ai/tasks/writeLinkedInEdits'
import { writeResume } from '../ai/tasks/writeResume'

// The 2.0a capabilities (PRD 10, #312): every tool the coach has, as one plain function with its kind and its input
// and output schemas. The guided engine and the stores call them here from buttons; the 2.0b tool registry (ai/tools/,
// #326) wraps the same entries for Claude. Each returns data (ids, counts, kinds and checked text), never a card and never
// on-screen copy. A read never returns a rejected fact, an answer to a deal-breaker or must-have, a contact's name or
// note, or a career break's reason (capabilities.test.ts holds every read to that).
//
// It sits in workflows/, a domain-services layer, not in domain/: it binds functions from honesty/, export/ and ai/tasks/,
// which domain/ may not import. It is not in ai/ either, which never reads contacts or career breaks.

/** read: looks at the person's data; generate: asks Claude (a 1.x task); propose: what a card asks the person to OK; code: a queue run by code. */
type CapabilityKind = 'read' | 'generate' | 'propose' | 'code'

/** What a capability may need beyond its input: the runtime, for one that asks Claude. */
interface CapabilityContext {
  rt?: Runtime
  signal?: AbortSignal
}

export interface Capability<I, O> {
  kind: CapabilityKind
  input: z.ZodType
  output: z.ZodType
  run(input: I, ctx?: CapabilityContext): O
}

const capability = <I, O>(c: Capability<I, O>): Capability<I, O> => c

// ───────── shared schemas

const id = z.string()
const ids = z.array(id)
const records = z.array(RecSchema)
const targets = z.array(TargetSchema)
const fits = z.map(id, FitReadSchema)
const answers = EligibilitySchema.shape.answers
const direction = DirectionSchema.nullable().optional()
const jobsInput = z.object({
  targets,
  fits,
  records,
  answers,
  direction,
  contacts: z.array(ContactSchema).optional(),
  today: z.date()
})
const verdict = z.enum(['apply', 'apply-with-referral', 'skip'])
const fitResult = z.enum(['met', 'partly', 'transferable', 'new'])
const status = TargetSchema.shape.status
const jobItem = z.object({
  id,
  company: z.string(),
  role: z.string(),
  tier: TargetSchema.shape.tier,
  status,
  addedAt: z.string(),
  statusSince: z.string().optional(),
  dueOn: z.string().optional(),
  postedOn: z.string().optional(),
  next: z.string(),
  fit: z.object({ createdAt: z.string(), verdict }).optional()
})
const draftKind = z.enum(['who', 'referral', 'informational', 'follow-up', 'school'])
const lineProblem = z.string()
const failure = z.object({ ok: z.literal(false), problem: lineProblem, term: z.string().optional() })
const breakFields = z.object({ start: z.string(), end: z.string(), label: z.enum(BREAK_LABELS), reason: z.string() })
const draftRec = z.custom<DraftRec>((v) => typeof v === 'object' && v !== null && 'kind' in v && 'prov' in v)
const resumeLine = z.object({
  section: z.enum(['summary', 'experience', 'skills', 'education', 'credentials']),
  positionId: id.optional(),
  text: z.string(),
  restsOn: ids
})

/** How the gaps read a requirement's words: the honesty layer's (domain/gaps.ts WordReader). */
const READ = { wordsOf, properTerms }

const verdictsOf = (i: JobsInput) => (t: Target) =>
  jobVerdict(t, i.fits.get(t.id), i.records, i.answers, i.direction ?? null, i.today)

/** A Claude task as a capability: the 1.x task through runTask, with its own answer schema as the output. */
function generate<I, O>(task: Task<I, O>, input: z.ZodType): Capability<I, Promise<O>> {
  return capability<I, Promise<O>>({
    kind: 'generate',
    input,
    output: task.schema,
    run: (i, ctx) => {
      if (!ctx?.rt) throw new Error(`${task.name} needs the runtime`)
      return runTask(ctx.rt, task, i, ctx.signal)
    }
  })
}

const factWords = (rec: Rec) => (rec.kind === 'achievement' ? rec.text : labelOf(rec))

export const CAPABILITIES = {
  // ───────── read
  profileStatus: capability({
    kind: 'read',
    input: z.object({
      records,
      sources: z.array(SourceSchema.pick({ kind: true })),
      targets: z.array(z.unknown()),
      direction
    }),
    output: z.object({
      facts: z.object({ confirmed: z.number(), needsOk: z.number() }),
      sources: z.number(),
      jobs: z.number(),
      missing: z.array(z.enum(['resume', 'facts', 'direction', 'jobs']))
    }),
    run: profileStatus
  }),
  listFacts: capability({
    kind: 'read',
    input: z.object({ records, kind: z.string().optional(), words: z.string().optional() }),
    output: z.array(z.object({ id, kind: z.string(), text: z.string(), quote: z.string(), confirmed: z.boolean() })),
    run: (i: Parameters<typeof listFacts>[0]) => listFacts(i)
  }),
  skillMap: capability({
    kind: 'read',
    input: z.object({ records, targets, fits }),
    output: z.object({
      asked: z.array(z.object({ id, name: z.string(), factIds: ids, targetIds: ids })),
      notAsked: z.array(z.object({ id, name: z.string(), factIds: ids, targetIds: ids }))
    }),
    run: skillMap
  }),
  gapsAcrossJobs: capability({
    kind: 'read',
    input: z.object({ targets, fits, records, answers, direction }),
    output: z.object({
      gaps: z.array(
        z.object({
          key: z.string(),
          text: z.string(),
          must: z.number(),
          nice: z.number(),
          targetIds: ids,
          kind: z.enum(['related', 'learnable', 'role', 'unknown']),
          relatedId: id.optional()
        })
      ),
      jobs: z.number(),
      read: z.number()
    }),
    run: (i: Omit<Parameters<typeof gapsAcross>[0], 'read'>) => gapsAcross({ ...i, read: READ })
  }),
  listJobs: capability({ kind: 'read', input: jobsInput, output: z.array(jobItem), run: listJobs }),
  getJob: capability({ kind: 'read', input: jobsInput.extend({ id }), output: jobItem.nullable(), run: getJob }),
  getFitRead: capability({
    kind: 'read',
    input: z.object({ targetId: id, targets, fits, records }),
    output: z
      .object({
        targetId: id,
        createdAt: z.string(),
        verdict,
        reason: z.string(),
        items: z.array(z.object({ requirementId: id, result: fitResult, recordIds: ids })),
        gaps: ids
      })
      .nullable(),
    run: getFitRead
  }),
  shortlist: capability({
    kind: 'read',
    input: jobsInput,
    output: z.object({ thisWeek: ids, afterThat: ids, answerFirst: ids, skip: ids }),
    run: (i: JobsInput) => {
      const s = shortlist({ targets: i.targets, fits: i.fits, verdictOf: verdictsOf(i) })
      const only = (ts: Target[]) => ts.map((t) => t.id)
      return {
        thisWeek: only(s.thisWeek),
        afterThat: only(s.afterThat),
        answerFirst: only(s.answerFirst),
        skip: only(s.skip)
      }
    }
  }),
  firstWeekPlan: capability({
    kind: 'read',
    input: z.object({
      records,
      sources: z.array(SourceSchema.pick({ kind: true })),
      targets: z.array(z.unknown()),
      done: z.array(z.enum(FIRST_WEEK_ITEMS)).optional()
    }),
    output: z.object({
      steps: z.array(
        z.object({
          id: z.enum(FIRST_WEEK_ITEMS),
          done: z.boolean(),
          why: z.enum(['resume', 'linkedin', 'job', 'proud']).optional()
        })
      ),
      roleId: id.optional()
    }),
    run: (i: Parameters<typeof firstWeekPlan>[0]) => {
      const p = firstWeekPlan(i)
      return { steps: p.steps, ...(p.role ? { roleId: p.role.id } : {}) }
    }
  }),
  privacyFacts: capability({
    kind: 'read',
    input: z.object({}),
    output: z.object({
      stored: z.array(z.string()),
      sentToClaude: z.array(z.string()),
      neverSent: z.array(z.string()),
      deleteFrom: z.literal('settings')
    }),
    run: () => privacyFacts()
  }),
  listContacts: capability({
    kind: 'read',
    input: z.object({ contacts: z.array(ContactSchema) }),
    output: z.array(z.object({ id, company: z.string() })),
    run: (i: { contacts: Parameters<typeof listContacts>[0] }) => listContacts(i.contacts)
  }),
  recruiterFlags: capability({
    kind: 'read',
    input: z.object({ records, breaks: z.array(CareerBreakSchema), today: z.date() }),
    output: z.array(
      z.object({
        key: z.string(),
        kind: z.enum(['short', 'overlap', 'gap', 'break']),
        ids,
        months: z.number(),
        brk: z.object({ label: z.enum(BREAK_LABELS), start: z.string(), end: z.string().optional() }).optional()
      })
    ),
    run: (i: { records: Rec[]; breaks: Parameters<typeof recruiterFlags>[1]; today: Date }) =>
      recruiterFlags(i.records, i.breaks, i.today)
  }),
  explainLine: capability({
    kind: 'read',
    input: z.object({ line: resumeLine, records }),
    output: z.union([
      z.object({ state: z.enum(['kept', 'marked']) }),
      z.object({ state: z.literal('left-out'), problem: lineProblem, term: z.string().optional() })
    ]),
    run: (i: { line: Parameters<typeof explainLine>[0]; records: Rec[] }) => explainLine(i.line, i.records)
  }),
  wordMap: capability({
    kind: 'read',
    input: z.object({ records, factId: id }),
    output: z.array(z.object({ from: z.string(), to: z.string(), field: z.string() })),
    run: (i: { records: Rec[]; factId: Id }) => {
      const rec = i.records.find((r) => r.id === i.factId)
      return rec && rec.prov.review !== 'rejected' ? suggestionsFor(factWords(rec)) : []
    }
  }),
  suggestRoles: capability({
    kind: 'read',
    input: z.object({ records }),
    output: z.array(z.object({ title: z.string(), factIds: ids, from: z.enum(['word-map', 'own']) })),
    run: (i: { records: Rec[] }) => suggestRoles(i.records, rolesThatFit(i.records))
  }),

  // ───────── generate: the 1.x Claude tasks, with their checks
  readResume: generate(readResume, z.object({ source: SourceSchema })),
  readLink: generate(readLink, z.object({ source: SourceSchema })),
  readPosting: generate(readPosting, z.object({ source: SourceSchema })),
  assessFit: generate(
    assessFit,
    z.object({ target: TargetSchema, records, direction: DirectionSchema.nullable(), answers: answers.optional() })
  ),
  writeResume: generate(writeResume, z.object({ target: TargetSchema, fit: FitReadSchema, records })),
  writeLinkedInEdits: generate(
    writeLinkedInEdits,
    z.object({
      current: z.object({
        headline: z.string(),
        about: z.string(),
        positions: z.array(z.object({ id, description: z.string() }))
      }),
      targets,
      records
    })
  ),

  // ───────── code: run by code, outside the conversation
  batchRead: capability({
    kind: 'code',
    input: z.object({ text: z.string() }),
    output: z.object({ jobs: z.array(z.object({ url: z.string() })).max(10) }),
    run: batchRead
  }),
  draftMessage: capability({
    kind: 'code',
    input: z.object({ kind: draftKind, targetId: id, contactId: id.optional(), records, used: ids.optional() }),
    output: z.object({ kind: draftKind, targetId: id, contactId: id.optional(), facts: ids }),
    run: draftMessage
  }),

  // ───────── propose: what a card asks the person to OK
  proposeFact: capability({
    kind: 'propose',
    input: z.object({ draft: draftRec, source: z.object({ text: z.string(), url: z.string().optional() }) }),
    output: z.object({ draft: draftRec.nullable(), removed: z.array(z.string()) }),
    run: (i: { draft: DraftRec; source: { text: string; url?: string } }) => {
      const removed: string[] = []
      return { draft: gateDraft(i.draft, i.source, removed), removed }
    }
  }),
  proposeEdit: capability({
    kind: 'propose',
    input: z.object({ records, recordId: id, text: z.string() }),
    output: z.union([z.object({ ok: z.literal(true), recordId: id, text: z.string() }), failure]),
    run: proposeEdit
  }),
  proposeBridge: capability({
    kind: 'propose',
    input: z.object({ records, recordId: id, text: z.string() }),
    output: z.union([z.object({ ok: z.literal(true), recordId: id, text: z.string() }), failure]),
    run: proposeBridge
  }),
  proposeCredential: capability({
    kind: 'propose',
    input: z.object({ values: z.record(z.string(), z.string()) }),
    output: z.record(z.string(), z.string()).nullable(),
    run: proposeCredential
  }),
  proposeCareerBreak: capability({
    kind: 'propose',
    input: breakFields,
    output: z.union([
      z.object({
        ok: z.literal(true),
        fields: CareerBreakSchema.pick({ start: true, end: true, label: true, reason: true })
      }),
      z.object({ ok: z.literal(false), bad: z.enum(['start', 'end']) })
    ]),
    run: checkBreak
  }),
  proposeContact: capability({
    kind: 'propose',
    input: z.object({ words: z.string() }),
    output: z
      .object({
        name: z.string(),
        company: z.string(),
        role: z.string().optional(),
        how: z.string().optional(),
        quote: z.string()
      })
      .nullable(),
    run: (i: { words: string }) => proposeContact(i.words)
  }),
  leaveOut: capability({
    kind: 'propose',
    input: z.object({ doc: z.custom<ResumeDoc>(), recordId: id, what: z.enum(['record', 'dates']) }),
    output: LeaveOutSchema,
    run: (i: { doc: ResumeDoc; recordId: Id; what: 'record' | 'dates' }) => {
      const doc = (i.what === 'dates' ? leaveOutDates : leaveOutRecord)(i.doc, i.recordId)
      return doc.leaveOut ?? { records: [], dates: [] }
    }
  }),
  setDirection: capability({
    kind: 'propose',
    input: z.object({ wants: z.string(), had: DirectionSchema.pick({ limits: true }).nullable().optional() }),
    output: DirectionSchema.pick({ wants: true, limits: true, skipped: true }).nullable(),
    run: setDirection
  })
}
