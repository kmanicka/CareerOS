// The format 4 migration (#510, PRD v2.5 11.2): a 2.2 backup restored in 2.5 keeps every confirmed fact and the
// private fields, shows the one-time US note the us-tech board shows, and takes Getting started back to the welcome
// answers when it had stopped at "Where are you searching?". The person in the file is fictional.
import { expect, test } from '@playwright/test'
import { expectAccessible } from './axe'
import { fixturePath, seedScript } from './seed'

const US = 'CareerOS now focuses on tech jobs in the US. Your data is kept.'

test('a 2.2 backup comes up in 2.5 with its facts, its private fields and the US note', async ({ page }) => {
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/#/settings')
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await page.getByLabel('Backup file').setInputFiles(fixturePath('backups/careeros-2.2.json'))
  await page.getByRole('group', { name: 'Restore backup' }).getByRole('button', { name: 'Restore' }).click()
  await expect(page.locator('#content').getByText('Restored.')).toBeVisible()

  const note = page.getByRole('region', { name: US })
  await expect(note).toBeVisible()
  await expect(note).toContainText('Advice on work permits, pay and support now follows US rules.')
  await expectAccessible(page, 'Settings with the US note')

  // Every confirmed fact is kept, and the break's reason and the contact's private note (in Network since #524) read
  // back in.
  await page.goto('/#/profile')
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible()
  await expect(page.getByText('Northwind Payments').first()).toBeVisible()
  await expect(page.getByText('Launched usage-based pricing for 4,000 merchants').first()).toBeVisible()
  await expect(page.getByText('Looked after my father after his operation.').first()).toBeVisible()
  await page.goto('/#/network/contact_sam')
  await expect(page.getByRole('heading', { level: 1, name: 'Sam Okafor' })).toBeVisible()
  await expect(page.getByText('Met at the payments meetup. Prefers email.')).toBeVisible()

  // OK dismisses the note for good.
  await note.getByRole('button', { name: 'OK' }).click()
  await expect(page.getByRole('region', { name: US })).toHaveCount(0)

  // Getting started had stopped at the country question: it offers the 2.5 welcome answers again.
  await page.goto('/#/start')
  const log = page.getByRole('log', { name: 'Conversation' })
  await expect(log.getByText('Where are you searching?')).toHaveCount(0)
  await expect(log.getByRole('button', { name: 'New graduate, or new to the US', exact: true })).toBeVisible()
  await expect(log.getByRole('button', { name: 'Leaving the military', exact: true })).toHaveCount(0)
})
