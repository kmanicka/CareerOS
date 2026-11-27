import { expect, test } from '@playwright/test'
import { fixture, fixturePath, seedScript } from './seed'

const POSTING = fixture('postings/acme-senior-pm.txt')
const h1 = (page: import('@playwright/test').Page, name: string) => page.getByRole('heading', { level: 1, name })

test('a new person goes from nothing to a tailored resume download', async ({ page }) => {
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/')

  await expect(h1(page, 'What are you looking for?')).toBeVisible()
  await page.getByRole('button', { name: 'Skip for now' }).click()

  await expect(h1(page, 'Add your resume')).toBeVisible()
  await page.getByLabel('Resume file').setInputFiles(fixturePath('jordan/resume.pdf'))

  await expect(h1(page, 'Add one job')).toBeVisible()
  await page.getByLabel('Paste the job posting').fill(POSTING)
  await page.getByRole('button', { name: 'Read pasted posting' }).click()

  // The fit read starts by itself.
  await expect(page).toHaveURL(/#\/targets\/tgt_/)
  await expect(page.getByText('Apply, with a referral')).toBeVisible()

  await page.getByRole('button', { name: 'Write resume' }).click()
  await expect(page.locator('.rlines > *').nth(4)).toBeVisible()
  expect(await page.locator('.rlines > *').count()).toBeGreaterThanOrEqual(5)

  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download Word' }).click()
  ])
  expect(download.suggestedFilename()).toBe('Jordan-Rivera-Acme-resume.docx')
})

test('with Claude unavailable, every step says so and can be finished by hand', async ({ page }) => {
  const notice = "Claude isn't available in this view. You can still do this by hand."
  await page.addInitScript({ content: seedScript('down') })
  await page.goto('/')

  await expect(h1(page, 'What are you looking for?')).toBeVisible()
  await page.getByLabel('What kind of role do you want next?').fill('Product lead')
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(h1(page, 'Add your resume')).toBeVisible()
  await page.getByLabel('Resume file').setInputFiles(fixturePath('jordan/resume.pdf'))
  await expect(page.getByText(notice)).toBeVisible()
  await page.getByLabel('Kind').selectOption('Skill')
  await page.getByLabel('Name', { exact: true }).fill('Product strategy')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(h1(page, 'Add one job')).toBeVisible()
  await page.getByLabel('Paste the job posting').fill(POSTING)
  await page.getByRole('button', { name: 'Read pasted posting' }).click()
  await expect(page.getByText(notice)).toBeVisible()
  await page.getByLabel('Company').fill('Acme')
  await page.getByLabel('Role').fill('Senior Product Manager, Payments')
  await page.getByRole('button', { name: 'Save this job' }).click()

  await expect(page).toHaveURL(/#\/targets\/tgt_/)
  await expect(h1(page, 'Acme · Senior Product Manager, Payments')).toBeVisible()
  await expect(page.getByText('Paste the posting text to get a fit read.')).toBeVisible()
})
