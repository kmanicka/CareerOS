// Fictional test data: Jordan Rivera against the Acme posting. Only tests import this file.
import type { Rec, Requirement, Target } from '../../model/types'

const prov = (review: Rec['prov']['review'] = 'unreviewed') => ({ sourceId: 'src_resume', quote: 'x', review })
const at = '2026-11-01T00:00:00.000Z'

export const RECORDS: Rec[] = [
  {
    id: 'rec_person',
    kind: 'person',
    name: 'Jordan Rivera',
    location: 'Austin, TX',
    prov: prov('confirmed'),
    updatedAt: at
  },
  {
    id: 'rec_pos_senior',
    kind: 'position',
    organization: 'Northwind Labs',
    title: 'Senior Product Manager, Monetization',
    start: '2025-01',
    end: 'present',
    prov: prov(),
    updatedAt: at
  },
  {
    id: 'rec_pos_growth',
    kind: 'position',
    organization: 'Northwind Labs',
    title: 'Product Manager, Growth',
    start: '2023-03',
    end: '2024-12',
    prov: prov('confirmed'),
    updatedAt: at
  },
  {
    id: 'rec_pos_dash',
    kind: 'position',
    organization: 'Acme Analytics',
    title: 'Product Manager, Dashboards',
    start: '2022-01',
    end: '2023-02',
    prov: prov(),
    updatedAt: at
  },
  {
    id: 'rec_ach_pricing',
    kind: 'achievement',
    text: 'Led the migration to usage-based pricing',
    numbers: [],
    prov: prov(),
    updatedAt: at
  },
  { id: 'rec_skill_sql', kind: 'skill', name: 'SQL', prov: prov('confirmed'), updatedAt: at },
  { id: 'rec_skill_stakeholder', kind: 'skill', name: 'Stakeholder management', prov: prov(), updatedAt: at },
  { id: 'rec_rejected', kind: 'skill', name: 'Kubernetes', prov: prov('rejected'), updatedAt: at }
]

export const REQUIREMENTS: Requirement[] = [
  {
    id: 'req_gate',
    text: 'Legally authorized to work in the United States without sponsorship',
    tier: 'gate',
    quote: 'q'
  },
  { id: 'req_years', text: '5 or more years in product management', tier: 'core', quote: 'q' },
  { id: 'req_payments', text: 'Experience shipping payments or billing software', tier: 'core', quote: 'q' },
  { id: 'req_sql', text: 'Comfort with SQL and dashboards', tier: 'listed', quote: 'q' },
  { id: 'req_comm', text: 'Excellent communication skills', tier: 'boilerplate', quote: 'q' }
]

export const TARGET: Target = {
  id: 'tgt_acme',
  sourceId: 'src_acme',
  company: 'Acme',
  role: 'Senior Product Manager, Payments',
  location: 'Chicago, IL (hybrid, 2 days in office)',
  requirements: REQUIREMENTS,
  knockouts: [],
  tier: 3,
  tierSetBy: 'app',
  reason: '',
  nextStep: 'Read the fit',
  status: 'To apply',
  addedAt: at
}
