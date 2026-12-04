// The code-time check for the two time targets (#317, PRD v2.1 section 1). With the local runtime Claude answers at
// once, so what is timed here is the app's own code: reading the file, the checks, saving and drawing the cards. Each
// path may add at most 2 s, so slow code is caught in CI. The real targets, with Claude on a free plan, are timed by
// the owner (docs/proofs/TIMING.md).
import { expect, test, type Page } from '@playwright/test'
import { expectAccessible } from './axe'
import { fixture, fixturePath, seedScript } from './seed'

const CODE_BUDGET_MS = 2000
const POSTING = fixture('postings/acme-senior-pm.txt')
const log = (page: Page) => page.getByRole('log', { name: 'Conversation' })
const reply = (page: Page, name: string) => log(page).getByRole('button', { name, exact: true }).last()

test('code alone adds under 2 s to resume → Facts found and to job → fit read', async ({ page }) => {
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/')
  await reply(page, 'Something else').click()

  // Resume to Facts found: from choosing the file to the card.
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), reply(page, 'Add my resume').click()])
  const r0 = Date.now()
  await chooser.setFiles(fixturePath('jordan/resume.pdf'))
  await expect(log(page).getByText('Facts found').first()).toBeVisible()
  const resumeMs = Date.now() - r0

  // One job to its fit read: from pressing "Read this as a job" to the deal-breaker questions, then from the last
  // answer to the verdict. The time the person spends answering is theirs, not the code's.
  const box = page.getByRole('textbox', { name: 'Message' })
  await box.focus()
  await page.evaluate((text) => {
    const data = new DataTransfer()
    data.setData('text/plain', text)
    document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
  }, POSTING)
  await box.fill(POSTING)
  await box.press('Enter')
  const read = reply(page, 'Read this as a job')
  await expect(read).toBeVisible()
  const j0 = Date.now()
  await read.click()
  const asks = log(page).getByRole('group', { name: 'What Acme asks first' })
  await expect(asks).toBeVisible()
  const askMs = Date.now() - j0
  await asks.getByRole('button', { name: 'No: Will you need them to sponsor you?' }).click()
  await asks.getByRole('button', { name: 'Yes: Are you authorized to work in the US?', exact: true }).click()
  await asks
    .getByRole('button', { name: 'Yes: Acme lists this: Chicago, IL (hybrid, 2 days in office)', exact: true })
    .click()
  const f0 = Date.now()
  await asks.getByRole('button', { name: 'Yes: Acme pays $150,000 - $180,000 plus bonus', exact: true }).click()
  await expect(log(page).getByText('Apply, with a referral')).toBeVisible()
  const jobMs = askMs + (Date.now() - f0)

  console.log(
    `CODE-TIME #317: resume to Facts found ${resumeMs} ms; job to fit read ${jobMs} ms (budget ${CODE_BUDGET_MS} ms each)`
  )
  expect(resumeMs, 'resume to Facts found, code alone').toBeLessThan(CODE_BUDGET_MS)
  expect(jobMs, 'job to fit read, code alone').toBeLessThan(CODE_BUDGET_MS)
  await expectAccessible(page, 'the job and its fit read')
})
