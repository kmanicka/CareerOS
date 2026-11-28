import { z } from 'zod'

const str = z.string()
const opt = z.string().optional()
const review = z.enum(['unreviewed', 'confirmed', 'rejected'])
const prov = z.object({ sourceId: str, quote: str, review, changed: z.boolean().optional() })
const base = { id: str, prov, updatedAt: str }

const SourceSchema = z.object({
  id: str,
  kind: z.enum(['resume', 'linkedin', 'link', 'typed', 'posting']),
  name: str,
  url: opt,
  text: str,
  addedAt: str
})

export const RecSchema = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('person'), name: str, headline: opt, email: opt, phone: opt, location: opt }),
  z.object({
    ...base,
    kind: z.literal('position'),
    organization: str,
    title: str,
    start: opt,
    end: opt,
    location: opt,
    plainTitle: opt
  }),
  z.object({ ...base, kind: z.literal('education'), school: str, degree: opt, field: opt, end: opt }),
  z.object({ ...base, kind: z.literal('credential'), name: str, issuer: opt, issued: opt }),
  z.object({ ...base, kind: z.literal('skill'), name: str }),
  z.object({ ...base, kind: z.literal('link'), label: str, url: str }),
  z.object({
    ...base,
    kind: z.literal('achievement'),
    positionId: opt,
    text: str,
    numbers: z.array(str),
    bridgeOf: opt
  })
])

const RequirementSchema = z.object({
  id: str,
  text: str,
  tier: z.enum(['gate', 'core', 'listed', 'boilerplate']),
  quote: str
})

const TargetSchema = z.object({
  id: str,
  sourceId: str,
  url: opt,
  company: str,
  role: str,
  location: opt,
  pay: opt,
  postedOn: opt,
  requirements: z.array(RequirementSchema),
  knockouts: z.array(str),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  tierSetBy: z.enum(['app', 'person']),
  reason: str,
  nextStep: str,
  status: z.enum([
    'To apply',
    'Applied',
    'Recruiter screen',
    'Interviewing',
    'Offer',
    'Rejected',
    'Withdrawn',
    'Skipped'
  ]),
  contact: opt,
  addedAt: str
})

const FitReadSchema = z.object({
  id: str,
  targetId: str,
  items: z.array(
    z.object({
      requirementId: str,
      result: z.enum(['met', 'partly', 'transferable', 'new']),
      recordIds: z.array(str),
      note: str
    })
  ),
  gaps: z.array(str),
  verdict: z.enum(['apply', 'apply-with-referral', 'skip']),
  reason: str,
  createdAt: str,
  baseVerdict: z.enum(['apply', 'apply-with-referral', 'skip']).optional(),
  baseReason: str.optional(),
  asks: z.array(str).optional()
})

const GATE_KINDS = [
  'work-authorization',
  'relocation',
  'onsite',
  'location',
  'travel',
  'clearance',
  'licence',
  'language',
  'notice',
  'other'
] as const
const EligibilitySchema = z.object({
  answers: z.array(
    z.object({
      key: str,
      kind: z.enum(GATE_KINDS),
      asked: str,
      answer: z.enum(['yes', 'no', 'with-sponsorship']),
      updatedAt: str
    })
  )
})

const ResumeLineSchema = z.object({
  id: str,
  section: z.enum(['summary', 'experience', 'skills', 'education', 'credentials']),
  positionId: opt,
  text: str,
  restsOn: z.array(str),
  needsConfirm: z.boolean()
})

const ResumeDocSchema = z.object({ id: str, targetId: str, lines: z.array(ResumeLineSchema), createdAt: str })

const DirectionSchema = z.object({ wants: str, limits: str, skipped: z.boolean() })

const LinkedInSnapshotSchema = z.object({
  headline: str,
  about: str,
  positions: z.array(z.object({ recordId: str.optional(), title: str, organization: str, description: str })),
  takenAt: str,
  sourceId: str
})
const LinkedInEditsSchema = z.object({
  edits: z.array(z.object({ field: str, proposed: str, restsOn: z.array(str) })),
  createdAt: str,
  takenAt: str
})

export const BackupSchema = z.object({
  app: z.literal('careeros'),
  schema: z.literal(1),
  exportedAt: str,
  sources: z.array(SourceSchema),
  records: z.array(RecSchema),
  targets: z.array(TargetSchema),
  fitReads: z.array(FitReadSchema),
  resumes: z.array(ResumeDocSchema),
  direction: DirectionSchema.nullable(),
  linkedin: LinkedInSnapshotSchema.optional(),
  linkedinEdits: LinkedInEditsSchema.optional(),
  eligibility: EligibilitySchema.optional()
})
