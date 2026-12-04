import type { DealBreakerCheck } from '../../domain/dealBreakers'
import type { EligibilityAnswer, Rec, Requirement, Target } from '../../model/types'

// "See someone like me" (PRD v2.5 section 4, design us-tech): two made-up people beside the product manager in
// sampleData.ts, each with one made-up job and a fit read written ahead of time. Nothing here is sent to Claude or
// saved; the sample runs each answer through the same checks as a real one, every time it opens.

const at = '2026-11-01T00:00:00.000Z'
const prov = (source: string) => (quote: string) => ({ sourceId: source, quote, review: 'confirmed' as const })
const req = (id: string, tier: Requirement['tier'], text: string, quote = text): Requirement => ({
  id,
  tier,
  text,
  quote
})
const job = (t: Pick<Target, 'id' | 'company' | 'role' | 'location' | 'requirements'>): Target => ({
  ...t,
  sourceId: `${t.id}_posting`,
  knockouts: [],
  tier: 3,
  tierSetBy: 'app',
  reason: '',
  nextStep: '',
  status: 'To apply',
  addedAt: at
})

export interface SamplePerson {
  id: 'eng' | 'opt'
  records: Rec[]
  target: Target
  /** Claude's fit read, written ahead of time; checked like a real one. */
  fit: unknown
  /** What the made-up person said about the job's deal-breakers; code settles each one from these. */
  answers?: EligibilityAnswer[]
  /** The words under a deal-breaker, where the person's own situation says more than the job's words. */
  notes?: Partial<Record<DealBreakerCheck, string>>
}

const e = prov('sample_eng_resume')
/** Jordan Lee: a senior backend engineer laid off from big tech, looking at a staff role. */
const ENG: SamplePerson = {
  id: 'eng',
  records: [
    {
      id: 'se_person',
      kind: 'person',
      name: 'Jordan Lee',
      location: 'Seattle, WA',
      prov: e('Jordan Lee, Seattle, WA'),
      updatedAt: at
    },
    {
      id: 'se_pos_staff',
      kind: 'position',
      organization: 'Evergreen Systems',
      title: 'Staff Software Engineer, Payments',
      start: '2024-01',
      end: '2026-10',
      prov: e('Staff Software Engineer, Payments, Evergreen Systems, January 2024 - October 2026'),
      updatedAt: at
    },
    {
      id: 'se_pos_senior',
      kind: 'position',
      organization: 'Evergreen Systems',
      title: 'Senior Software Engineer',
      start: '2018-10',
      end: '2023-12',
      prov: e('Senior Software Engineer, Evergreen Systems, October 2018 - December 2023'),
      updatedAt: at
    },
    {
      id: 'se_ledger',
      kind: 'achievement',
      positionId: 'se_pos_staff',
      text: 'Led the ledger service rewrite, 40,000 requests a second',
      numbers: ['40,000'],
      prov: e('Led the ledger service rewrite, 40,000 requests a second'),
      updatedAt: at
    },
    {
      id: 'se_go',
      kind: 'achievement',
      positionId: 'se_pos_senior',
      text: 'Wrote and ran Go services in production, 6 years',
      numbers: ['6'],
      prov: e('Wrote and ran Go services in production, 6 years'),
      updatedAt: at
    },
    { id: 'se_skill_go', kind: 'skill', name: 'Go', prov: e('Go'), updatedAt: at }
  ],
  target: job({
    id: 'sample_job_stripe',
    company: 'Stripe',
    role: 'Staff Backend Engineer, Payments',
    location: 'Seattle, or remote in the US',
    requirements: [
      req('se_req_ledger', 'core', 'Designed and ran high-volume payment or ledger services'),
      req('se_req_staff', 'core', '5 or more years at staff level or above'),
      req('se_req_go', 'core', 'Go or Java in production')
    ]
  }),
  fit: {
    items: [
      {
        requirementId: 'se_req_ledger',
        result: 'met',
        recordIds: ['se_ledger'],
        note: 'Led the ledger service rewrite, 40,000 requests a second'
      },
      {
        requirementId: 'se_req_staff',
        result: 'partly',
        recordIds: ['se_pos_staff'],
        note: 'Staff engineer since 2024'
      },
      {
        requirementId: 'se_req_go',
        result: 'met',
        recordIds: ['se_go', 'se_skill_go'],
        note: 'Go, 6 years'
      }
    ],
    gaps: ['se_req_staff'],
    verdict: 'apply-with-referral',
    reason:
      'Jordan Lee has run payment systems at this scale. A referral helps, since the posting asks for 5 or more years at staff level, and Jordan has been a staff engineer since 2024.'
  }
}

const o = prov('sample_opt_resume')
/** Wei Chen: a new grad on OPT, who will need sponsorship, looking at a first data engineering job. */
const OPT: SamplePerson = {
  id: 'opt',
  records: [
    {
      id: 'so_person',
      kind: 'person',
      name: 'Wei Chen',
      location: 'New York, NY',
      prov: o('Wei Chen, New York, NY'),
      updatedAt: at
    },
    {
      id: 'so_edu',
      kind: 'education',
      school: 'Hudson University',
      degree: 'Master of Science in Data Science',
      end: '2026',
      prov: o('Master of Science in Data Science, Hudson University, 2026'),
      updatedAt: at
    },
    {
      id: 'so_pos_intern',
      kind: 'position',
      organization: 'Larkspur Analytics',
      title: 'Data Engineering Intern',
      start: '2025-06',
      end: '2025-08',
      prov: o('Data Engineering Intern, Larkspur Analytics, June 2025 - August 2025'),
      updatedAt: at
    },
    {
      id: 'so_pipeline',
      kind: 'achievement',
      positionId: 'so_pos_intern',
      text: 'Built a daily Airflow pipeline in Python and SQL that loads 2 million rows',
      numbers: ['2 million'],
      prov: o('Built a daily Airflow pipeline in Python and SQL that loads 2 million rows'),
      updatedAt: at
    },
    { id: 'so_skill_python', kind: 'skill', name: 'Python', prov: o('Python'), updatedAt: at },
    { id: 'so_skill_sql', kind: 'skill', name: 'SQL', prov: o('SQL'), updatedAt: at },
    { id: 'so_skill_airflow', kind: 'skill', name: 'Airflow', prov: o('Airflow'), updatedAt: at }
  ],
  target: job({
    id: 'sample_job_datadog',
    company: 'Datadog',
    role: 'Data Engineer I',
    location: 'New York, hybrid',
    requirements: [
      // The posting's own words say it sponsors, so code reads "Sponsors" from them.
      req('so_req_auth', 'gate', 'Authorized to work in the US', 'We sponsor visas for this role.'),
      req('so_req_office', 'gate', 'New York, 3 days a week'),
      req('so_req_pipes', 'core', 'Experience building data pipelines in Python and SQL'),
      req('so_req_airflow', 'core', 'Airflow or a similar scheduler'),
      req('so_req_spark', 'listed', 'Familiar with Spark')
    ]
  }),
  answers: [
    {
      key: 'sponsorship',
      kind: 'sponsorship',
      asked: 'Will you need them to sponsor you?',
      answer: 'yes',
      updatedAt: at
    },
    {
      key: 'onsite:new york, 3 days a week',
      kind: 'onsite',
      asked: 'New York, 3 days a week',
      answer: 'yes',
      updatedAt: at
    }
  ],
  notes: { work: 'On OPT now, with the STEM extension to come' },
  fit: {
    items: [
      { requirementId: 'so_req_auth', result: 'new', recordIds: [], note: '' },
      { requirementId: 'so_req_office', result: 'new', recordIds: [], note: '' },
      {
        requirementId: 'so_req_pipes',
        result: 'met',
        recordIds: ['so_pipeline', 'so_skill_python', 'so_skill_sql'],
        note: 'Built a daily pipeline in Python and SQL in an internship'
      },
      {
        requirementId: 'so_req_airflow',
        result: 'met',
        recordIds: ['so_pipeline', 'so_skill_airflow'],
        note: 'The internship pipeline ran on Airflow'
      },
      {
        requirementId: 'so_req_spark',
        result: 'new',
        recordIds: [],
        note: 'Nothing in the profile shows Spark'
      }
    ],
    gaps: ['so_req_spark'],
    verdict: 'apply',
    reason: 'Wei Chen has built the kind of pipeline this job is about, and Spark is listed, not core.'
  }
}

/** Jordan Lee first: the default sample. The product manager sits between them, in sampleData.ts. */
export const SAMPLE_PEOPLE: SamplePerson[] = [ENG, OPT]
