// Stories (#354) and offers (#358): their own collections from schema 3, in backup, restore and Delete everything.
import { describe, expect, it } from 'vitest'
import { localRuntime } from '../runtime/local'
import { exportBackup, importBackup } from './backup'
import { createRepo } from './repo'
import type { Offer, Story } from './types'

const AT = '2026-11-30T10:00:00.000Z'
const STORY: Story = {
  id: 'story_1',
  title: 'A conflict over pricing',
  theme: 'a conflict',
  parts: {
    situation: { text: 'At Northwind Labs, as Senior Product Manager, Monetization,', facts: ['rec_pos_growth'] },
    task: { text: '', facts: [], blank: true },
    action: { text: 'I raised trial-to-active conversion from 31% to 37%.', facts: ['rec_ach_conv'] },
    result: { text: '', facts: [], blank: true }
  },
  recordIds: ['rec_pos_growth', 'rec_ach_conv'],
  targetIds: [],
  createdAt: AT,
  updatedAt: AT
}
const OFFER: Offer = {
  id: 'offer_1',
  company: 'Acme',
  role: 'Senior Product Manager',
  items: [
    { kind: 'base', amount: 180000, currency: 'USD', period: 'year' },
    { kind: 'equity', amount: 4000, period: 'once', vesting: '4 years, monthly', cliff: '1 year' }
  ],
  createdAt: AT,
  updatedAt: AT
}

describe('stories and offers in backups (schema 3)', () => {
  it('a backup holds them, a restore puts them back, and one without them restores none', async () => {
    const from = createRepo(localRuntime().store)
    await from.stories.put(STORY)
    await from.offers.put(OFFER)
    const json = await exportBackup(from)
    expect(JSON.parse(json)).toMatchObject({ schema: 4, stories: [STORY], offers: [OFFER] })
    const to = createRepo(localRuntime().store)
    expect(await importBackup(to, json)).toEqual({ ok: true })
    expect(await to.stories.all()).toEqual([{ ...STORY, rev: 1 }])
    expect(await to.offers.all()).toEqual([{ ...OFFER, rev: 1 }])
    await importBackup(to, await exportBackup(createRepo(localRuntime().store)))
    expect(await to.stories.all()).toEqual([])
    expect(await to.offers.all()).toEqual([])
  })

  it('Delete everything removes them', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.stories.put(STORY)
    await repo.offers.put(OFFER)
    await repo.wipe()
    expect(await repo.stories.all()).toEqual([])
    expect(await repo.offers.all()).toEqual([])
  })

  it('refuses an offer item with a currency that is not a three-letter code', async () => {
    const repo = createRepo(localRuntime().store)
    await repo.offers.put(OFFER)
    const file = JSON.parse(await exportBackup(repo))
    file.offers[0].items[0].currency = 'dollars'
    expect(await importBackup(createRepo(localRuntime().store), JSON.stringify(file))).toMatchObject({ ok: false })
  })
})
