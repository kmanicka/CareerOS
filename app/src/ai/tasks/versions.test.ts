import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { aSource } from '../../test/builders'
import { FIT, RESUME_RECORDS, TARGET } from '../../test/fixtures/resumeFixtures'
import type { Task } from '../task'
import { assessFit } from './assessFit'
import { readLink } from './readLink'
import { readPosting } from './readPosting'
import { readResume } from './readResume'
import { writeLinkedInEdits } from './writeLinkedInEdits'
import { writeResume } from './writeResume'
import { secondOpinion } from './secondOpinion'
import { mockFeedback } from './mockFeedback'
import { rankWeek } from './rankWeek'
import { explainTopics } from './explainTopics'

// The guard on task versions: a task's prompt (for one fixed input) and its schema are hashed together, and the hash is
// kept in versions.json beside the version. A change to either without raising `version` fails here.
// After raising a version, run `UPDATE_TASK_VERSIONS=1 npx vitest run src/ai/tasks/versions.test.ts` to record the new hash.

const source = aSource({ text: 'Jordan Rivera\nSenior Analyst, Acme Corp, 2021 - present\nSQL' })
const cases: [Task<never, unknown>, unknown][] = [
  [readResume, { source }],
  [readLink, { source: { ...source, kind: 'link', url: 'https://example.com/jordan' } }],
  [readPosting, { source: { ...source, kind: 'posting' } }],
  [
    secondOpinion,
    {
      sentences: [
        {
          text: 'You led the migration.',
          records: [{ id: 'a1', kind: 'achievement', text: 'Helped with the migration' }]
        }
      ]
    }
  ],
  [
    mockFeedback,
    {
      interviewer: '- Real numbers and real scope.',
      question: 'Tell me about a time your work showed this: SQL.',
      answer: 'I wrote the queries for our pricing dashboard.',
      records: [{ id: 'a1', kind: 'achievement', text: 'Built the pricing dashboard in SQL' }]
    }
  ],
  [
    rankWeek,
    { steps: [{ key: 'thank:c1', kind: 'thank', basis: 'intro', daysAgo: 9, warmth: 'know-well', jobId: 't1' }] }
  ],
  [
    explainTopics,
    {
      topics: [
        {
          key: 'kubernetes',
          topic: 'Kubernetes',
          jobs: [{ company: 'Acme', stage: 'Interviewing', must: true, fresh: true }],
          of: 3,
          hours: 15,
          weeks: 3,
          hoursPerWeek: 5,
          pathInProgress: false
        }
      ],
      records: []
    }
  ],
  [assessFit, { target: TARGET, records: RESUME_RECORDS, direction: null, answers: [] }],
  [writeResume, { target: TARGET, fit: FIT, records: RESUME_RECORDS }],
  [
    writeLinkedInEdits,
    {
      current: { headline: 'Analyst', about: 'I work with data.', positions: [] },
      targets: [TARGET],
      records: RESUME_RECORDS
    }
  ]
]

interface Entry {
  name: string
  version: number
  hash: string
}

// Tests run from app/ (vitest's root).
const FILE = resolve(process.cwd(), 'src/ai/tasks/versions.json')

function hashOf(task: Task<never, unknown>, input: unknown): string {
  const schema = z.toJSONSchema(task.schema, { unrepresentable: 'any' })
  return createHash('sha256')
    .update(task.prompt(input as never))
    .update('\n')
    .update(JSON.stringify(schema))
    .digest('hex')
}

const now: Entry[] = cases.map(([task, input]) => ({
  name: task.name,
  version: task.version,
  hash: hashOf(task, input)
}))

if (process.env.UPDATE_TASK_VERSIONS) writeFileSync(FILE, `${JSON.stringify(now, null, 2)}\n`)
const kept = JSON.parse(readFileSync(FILE, 'utf8')) as Entry[]

describe('task versions', () => {
  it.each(now)('$name keeps its version with its prompt and schema', (entry) => {
    const was = kept.find((k) => k.name === entry.name)
    expect(was, `Add ${entry.name} to versions.json`).toBeDefined()
    if (was!.hash !== entry.hash && was!.version === entry.version)
      expect.fail(`Raise ${entry.name}.version: its prompt or schema changed`)
    expect(was, `Record the new hash in versions.json for ${entry.name}`).toEqual(entry)
  })

  it('starts every task at version 1 or more', () => {
    for (const e of now) expect(e.version).toBeGreaterThanOrEqual(1)
  })
})
