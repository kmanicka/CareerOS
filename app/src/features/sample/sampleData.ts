import type { Rec, Requirement, Target } from '../../model/types'

// The product manager sample: a made-up person (Maya Patel, who has the same facts as Jordan Rivera in the test fixtures
// in app/fixtures/jordan, under her own name) and two made-up jobs. The answers below were written ahead of time, as Claude might give them. Nothing here is sent to Claude,
// and none of it is ever saved: the sample screen runs these answers through the app's own checks each time it opens.

const at = '2026-11-01T00:00:00.000Z'
const SOURCE = 'sample_resume'
const prov = (quote: string) => ({ sourceId: SOURCE, quote, review: 'confirmed' as const })

export const SAMPLE_RECORDS: Rec[] = [
  {
    id: 'sample_person',
    kind: 'person',
    name: 'Maya Patel',
    email: 'maya.patel@example.com',
    phone: '+1 512 555 0147',
    location: 'Austin, TX',
    prov: prov('Maya Patel, Austin, TX'),
    updatedAt: at
  },
  {
    id: 'sample_pos_senior',
    kind: 'position',
    organization: 'Northwind Labs',
    title: 'Senior Product Manager, Monetization',
    start: '2025-01',
    end: 'present',
    prov: prov('Senior Product Manager, Monetization | January 2025 - present'),
    updatedAt: at
  },
  {
    id: 'sample_pos_growth',
    kind: 'position',
    organization: 'Northwind Labs',
    title: 'Product Manager, Growth',
    start: '2023-03',
    end: '2024-12',
    prov: prov('Product Manager, Growth | March 2023 - December 2024'),
    updatedAt: at
  },
  {
    id: 'sample_pos_dash',
    kind: 'position',
    organization: 'Acme Analytics',
    title: 'Product Manager, Dashboards',
    start: '2022-01',
    end: '2023-02',
    prov: prov('Product Manager, Dashboards | January 2022 - February 2023'),
    updatedAt: at
  },
  {
    id: 'sample_ach_pricing',
    kind: 'achievement',
    positionId: 'sample_pos_senior',
    text: 'Led the migration to usage-based pricing: added $2.4M ARR in two quarters with under 1% churn among migrated accounts',
    numbers: ['2.4m', '1%'],
    prov: prov('Led the migration to usage-based pricing: added $2.4M ARR in two quarters'),
    updatedAt: at
  },
  {
    id: 'sample_ach_squad',
    kind: 'achievement',
    positionId: 'sample_pos_senior',
    text: 'Lead a squad of six engineers, a designer and an analyst; own a $400,000 budget',
    numbers: ['400,000'],
    prov: prov('Lead a squad of six engineers, a designer and an analyst; own a $400,000 budget.'),
    updatedAt: at
  },
  {
    id: 'sample_ach_conv',
    kind: 'achievement',
    positionId: 'sample_pos_growth',
    text: 'Raised trial-to-active conversion from 31% to 37% across 14 experiments in the self-serve onboarding redesign',
    numbers: ['31%', '37%', '14'],
    prov: prov('Raised trial-to-active conversion from 31% to 37% across 14 experiments'),
    updatedAt: at
  },
  {
    id: 'sample_ach_dash',
    kind: 'achievement',
    positionId: 'sample_pos_dash',
    text: 'Shipped self-serve dashboards and cut analyst ticket volume by 40% within a quarter of launch',
    numbers: ['40%'],
    prov: prov('Shipped self-serve dashboards and cut analyst ticket volume by 40%'),
    updatedAt: at
  },
  { id: 'sample_skill_sql', kind: 'skill', name: 'SQL', prov: prov('SQL'), updatedAt: at },
  {
    id: 'sample_skill_pricing',
    kind: 'skill',
    name: 'Pricing and packaging',
    prov: prov('Pricing and packaging'),
    updatedAt: at
  },
  {
    id: 'sample_skill_stakeholder',
    kind: 'skill',
    name: 'Stakeholder management',
    prov: prov('Stakeholder management'),
    updatedAt: at
  },
  {
    id: 'sample_edu_mba',
    kind: 'education',
    school: 'Lakeshore University',
    degree: 'Master of Business Administration',
    end: '2023',
    prov: prov('Master of Business Administration, Lakeshore University, 2023'),
    updatedAt: at
  }
]

const req = (id: string, tier: Requirement['tier'], text: string): Requirement => ({ id, tier, text, quote: text })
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

/** A job the sample fits well enough to write a resume for. */
export const SAMPLE_APPLY = job({
  id: 'sample_job_harbor',
  company: 'Harbor Pay',
  role: 'Senior Product Manager, Billing',
  location: 'Remote (United States)',
  requirements: [
    req('sample_req_years', 'core', '5 or more years in product management'),
    req('sample_req_billing', 'core', 'Experience shipping pricing or billing software'),
    req('sample_req_sql', 'listed', 'Comfort with SQL and dashboards'),
    req('sample_req_comm', 'boilerplate', 'Excellent communication skills')
  ]
})

/** A job the sample is told to skip. */
export const SAMPLE_SKIP = job({
  id: 'sample_job_globex',
  company: 'Globex',
  role: 'Group Product Manager, Logistics Platform',
  location: 'Remote (United States)',
  requirements: [
    req(
      'sample_req_gpm_years',
      'core',
      '8 or more years in product management, including 3 years leading product managers'
    ),
    req('sample_req_logistics', 'core', 'Experience with marketplaces or logistics software'),
    req('sample_req_writing', 'listed', 'Strong written communication')
  ]
})

/** Claude's fit read for the first job, written ahead of time. */
export const APPLY_FIT_ANSWER: unknown = {
  items: [
    {
      requirementId: 'sample_req_years',
      result: 'met',
      recordIds: ['sample_pos_senior', 'sample_pos_growth', 'sample_pos_dash'],
      note: 'Several years in product management roles.'
    },
    {
      requirementId: 'sample_req_billing',
      result: 'met',
      recordIds: ['sample_ach_pricing', 'sample_skill_pricing'],
      note: 'You led the migration to usage-based pricing.'
    },
    {
      requirementId: 'sample_req_sql',
      result: 'met',
      recordIds: ['sample_skill_sql', 'sample_ach_dash'],
      note: 'SQL is on your skills list, and you shipped self-serve dashboards.'
    },
    {
      requirementId: 'sample_req_comm',
      result: 'met',
      recordIds: ['sample_skill_stakeholder'],
      note: 'Stakeholder management is on your skills list.'
    }
  ],
  gaps: [],
  verdict: 'apply',
  reason: 'You have the product years and the pricing work this job asks for.'
}

/**
 * Claude's resume lines for the first job, written ahead of time. One of them raises a figure: the facts say $2.4M in
 * two quarters, the line says $3M in one quarter. The check leaves that line out.
 */
export const APPLY_RESUME_ANSWER: unknown = {
  lines: [
    {
      section: 'summary',
      text: 'Product manager who moved customers to usage-based pricing and raised self-serve conversion.',
      restsOn: ['sample_ach_pricing', 'sample_ach_conv', 'sample_pos_senior']
    },
    {
      section: 'experience',
      positionId: 'sample_pos_senior',
      text: 'Led the migration to usage-based pricing and added $2.4M ARR in two quarters.',
      restsOn: ['sample_ach_pricing']
    },
    {
      section: 'experience',
      positionId: 'sample_pos_senior',
      text: 'Added $3M ARR in one quarter by moving customers to usage-based pricing.',
      restsOn: ['sample_ach_pricing']
    },
    {
      section: 'experience',
      positionId: 'sample_pos_senior',
      text: 'Lead a squad of six engineers, a designer and an analyst, and own a $400,000 budget.',
      restsOn: ['sample_ach_squad']
    },
    {
      section: 'experience',
      positionId: 'sample_pos_growth',
      text: 'Raised trial-to-active conversion from 31% to 37% across 14 experiments in the self-serve onboarding redesign.',
      restsOn: ['sample_ach_conv']
    },
    {
      section: 'experience',
      positionId: 'sample_pos_dash',
      text: 'Shipped self-serve dashboards and cut analyst ticket volume by 40% within a quarter of launch.',
      restsOn: ['sample_ach_dash']
    },
    { section: 'skills', text: 'SQL', restsOn: ['sample_skill_sql'] },
    { section: 'skills', text: 'Pricing and packaging', restsOn: ['sample_skill_pricing'] },
    { section: 'skills', text: 'Stakeholder management', restsOn: ['sample_skill_stakeholder'] }
  ]
}

/** Claude's fit read for the second job, written ahead of time: skip it. */
export const SKIP_FIT_ANSWER: unknown = {
  items: [
    {
      requirementId: 'sample_req_gpm_years',
      result: 'partly',
      recordIds: ['sample_pos_senior', 'sample_pos_growth', 'sample_pos_dash'],
      note: 'Several years in product management, but nothing shows leading product managers.'
    },
    {
      requirementId: 'sample_req_logistics',
      result: 'new',
      recordIds: [],
      note: 'Nothing in your profile shows marketplaces or logistics software.'
    },
    {
      requirementId: 'sample_req_writing',
      result: 'partly',
      recordIds: ['sample_skill_stakeholder'],
      note: 'Stakeholder management is on your skills list. Nothing shows writing.'
    }
  ],
  gaps: [],
  verdict: 'skip',
  reason:
    'This role leads product managers in logistics software, and nothing in your profile shows leading product managers or logistics work.'
}
