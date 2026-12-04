import { describe, expect, it } from 'vitest'
import type { TopicSeen } from '../../domain/learnNext'
import { aRecord } from '../../test/builders'
import { checkAnswer } from '../task'
import { explainTopics, keepTopicWhy } from './explainTopics'

// What to learn next (#532): Claude words code's top three; code keeps its own order and only checked whys.

const K8S: TopicSeen = {
  key: 'kubernetes',
  topic: 'Kubernetes',
  jobs: [
    { company: 'Datadog', stage: 'Applied', must: true, fresh: true },
    { company: 'Snowflake', stage: 'Interviewing', must: false, fresh: false }
  ],
  of: 7,
  hours: 15,
  weeks: 3,
  hoursPerWeek: 5,
  pathInProgress: false
}
const SQL: TopicSeen = { ...K8S, key: 'sql', topic: 'SQL', pathInProgress: true }
const RECORDS = [
  aRecord('skill', { id: 'rec_k8s', name: 'Kubernetes' }),
  aRecord('person', { id: 'rec_me', name: 'Jordan Lee' })
]
const keep = (why: string) => keepTopicWhy(why, K8S, RECORDS)

describe('explainTopics', () => {
  it('gives Claude each topic as data: its words, the companies and stages asking, and code’s figures; never a fact', () => {
    const p = explainTopics.prompt({ topics: [K8S, SQL], records: RECORDS })
    expect(p).toContain(
      '[kubernetes] Kubernetes; asked by: Datadog (Applied; must-have; new), Snowflake (Interviewing; nice to have; partly met); 7 open jobs read in all; about 15 hours: 3 weeks at 5 a week'
    )
    expect(p).toContain('[sql] SQL;')
    expect(p).toContain('a learning path for it is in progress')
    expect(p).toContain('Never name a course, a provider')
    expect(p).not.toContain('Jordan')
  })

  it('keeps code’s order and topics, drops keys Claude made up, and a why that fails the check', () => {
    const out = checkAnswer(
      explainTopics,
      {
        topics: [
          { key: 'sql', why: 'Take the Udemy course on it.' },
          { key: 'made-up', why: 'Invented.' },
          { key: 'kubernetes', why: 'Datadog lists it as a must-have, and it builds toward what Snowflake asks' }
        ]
      },
      { topics: [K8S, SQL], records: RECORDS }
    )
    expect(out).toEqual({
      topics: [
        { key: 'kubernetes', why: 'Datadog lists it as a must-have, and it builds toward what Snowflake asks.' },
        { key: 'sql' }
      ]
    })
  })

  it('keeps a why of one or two short sentences naming only the topic and the companies asking', () => {
    expect(keep('Datadog and Snowflake both ask for it. Running one small service on it covers most of that.')).toBe(
      'Datadog and Snowflake both ask for it. Running one small service on it covers most of that.'
    )
    expect(keep('It is the quickest to learn, and Snowflake is the nearest of your jobs.')).toBeDefined()
    expect(keep('You could run a small service of your own on it.')).toBeDefined()
  })

  it('drops a course, a provider, a link, a figure or a name code didn’t give', () => {
    expect(keep('A Coursera class would cover it.')).toBeUndefined()
    expect(keep('Try a bootcamp on it.')).toBeUndefined()
    expect(keep('The docs at kubernetes.io cover it.')).toBeUndefined()
    expect(keep('Datadog asks for 3 years of it.')).toBeUndefined()
    expect(keep('Priya at Datadog would know.')).toBeUndefined()
    expect(keep('Google asks for it too.')).toBeUndefined()
    expect(keep('It is short. It is useful. Datadog wants it.')).toBeUndefined()
    expect(keep(Array(31).fill('it').join(' '))).toBeUndefined()
  })

  it('runs the chat claim check: no promise of an outcome, nothing verified, nothing about the person’s facts', () => {
    expect(keep('Learn it and you will get the job at Datadog.')).toBeUndefined()
    expect(keep('Datadog has verified that it matters.')).toBeUndefined()
    // Claude is given no facts: a sentence about what the person has done is dropped, even when a record would back it.
    expect(keep('You already use Kubernetes, so it builds on that.')).toBeUndefined()
    expect(keep('Your experience makes it quick to pick up.')).toBeUndefined()
  })
})
