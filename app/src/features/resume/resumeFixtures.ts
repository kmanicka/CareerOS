// Fictional test data: Jordan Rivera's profile (from fixtures/jordan/resume.txt) for the Acme job. Only tests import this file.
import type { FitRead, Rec } from '../../model/types'
import { RECORDS, TARGET } from '../fit/fitFixtures'

export { TARGET }
const at = '2026-11-01T00:00:00.000Z'
const prov = (review: Rec['prov']['review'] = 'unreviewed') => ({ sourceId: 'src_resume', quote: 'x', review })

const person = RECORDS[0]
if (person.kind !== 'person') throw new Error('fixture order changed')

export const RESUME_RECORDS: Rec[] = [
  { ...person, email: 'jordan.rivera@example.com', phone: '+1 512 555 0147' },
  ...RECORDS.slice(1).filter((r) => r.id !== 'rec_ach_pricing'),
  { id: 'rec_skill_pricing', kind: 'skill', name: 'Pricing and packaging', prov: prov('confirmed'), updatedAt: at },
  {
    id: 'rec_ach_pricing',
    kind: 'achievement',
    positionId: 'rec_pos_senior',
    text: 'Led the migration to usage-based pricing: added $2.4M ARR in two quarters with under 1% churn',
    numbers: ['2.4m', '1%'],
    prov: prov(),
    updatedAt: at
  },
  {
    id: 'rec_ach_conv',
    kind: 'achievement',
    positionId: 'rec_pos_growth',
    text: 'Raised trial-to-active conversion from 31% to 37% across 14 experiments in the self-serve onboarding redesign',
    numbers: ['31%', '37%', '14'],
    prov: prov('confirmed'),
    updatedAt: at
  },
  {
    id: 'rec_ach_dash',
    kind: 'achievement',
    positionId: 'rec_pos_dash',
    text: 'Shipped self-serve dashboards and cut analyst ticket volume by 40% within a quarter of launch',
    numbers: ['40%'],
    prov: prov(),
    updatedAt: at
  },
  {
    id: 'rec_link_site',
    kind: 'link',
    label: 'Portfolio',
    url: 'https://jordanrivera.example.com',
    prov: prov('confirmed'),
    updatedAt: at
  },
  {
    id: 'rec_link_gh',
    kind: 'link',
    label: 'GitHub',
    url: 'https://github.example.com/jordanrivera',
    prov: prov('confirmed'),
    updatedAt: at
  },
  {
    id: 'rec_link_third',
    kind: 'link',
    label: 'Blog',
    url: 'https://blog.example.com/jordan',
    prov: prov('confirmed'),
    updatedAt: at
  },
  {
    id: 'rec_edu_mba',
    kind: 'education',
    school: 'Lakeshore University',
    degree: 'Master of Business Administration',
    end: '2023',
    prov: prov(),
    updatedAt: at
  },
  {
    id: 'rec_edu_bsc',
    kind: 'education',
    school: 'Lakeshore University',
    degree: 'BSc',
    field: 'Economics',
    end: '2018',
    prov: prov('confirmed'),
    updatedAt: at
  },
  {
    id: 'rec_cred_cpo',
    kind: 'credential',
    name: 'Certified Product Owner',
    issuer: 'Product Practice Council',
    issued: '2025',
    prov: prov(),
    updatedAt: at
  }
]

export const FIT: FitRead = {
  id: 'fit_1',
  targetId: TARGET.id,
  createdAt: '2026-11-02T00:00:00.000Z',
  gaps: ['req_gate'],
  verdict: 'apply-with-referral',
  reason: 'You have the product background, but nothing shows payments software, so a person inside Acme would help.',
  items: [
    {
      requirementId: 'req_years',
      result: 'met',
      recordIds: ['rec_pos_senior', 'rec_pos_growth', 'rec_pos_dash'],
      note: 'Several years in product management.'
    },
    {
      requirementId: 'req_payments',
      result: 'transferable',
      recordIds: ['rec_ach_pricing'],
      note: 'Usage-based pricing is billing work.'
    },
    { requirementId: 'req_sql', result: 'met', recordIds: ['rec_skill_sql'], note: 'SQL is on your skills list.' }
  ]
}
