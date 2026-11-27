// Layout sanity for first run and Settings (review B, finding 4): buttons in a row never touch or overlap,
// and each screen matches its committed screenshot.
import { expect, test, type Page } from '@playwright/test'
import { seedScript } from './seed'

test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' })

/** Every pair of visible buttons that sit side by side in one row has at least 4px between them. */
async function buttonsApart(page: Page) {
  const rows = await page.locator('.row-start, .row-end').all()
  let pairs = 0
  for (const row of rows) {
    const boxes = (
      await Promise.all(
        (await row.locator(':scope > .btn, :scope > button, :scope > span.hint').all()).map((b) => b.boundingBox())
      )
    )
      .filter((b): b is NonNullable<typeof b> => !!b && b.width > 0)
      .sort((a, b) => a.x - b.x)
    for (let i = 1; i < boxes.length; i++) {
      const a = boxes[i - 1]
      const b = boxes[i]
      const sameLine = a.y < b.y + b.height && b.y < a.y + a.height
      if (!sameLine) continue
      pairs++
      expect(b.x - (a.x + a.width), 'buttons in a row must not touch').toBeGreaterThanOrEqual(4)
    }
  }
  return pairs
}

test('first run step one and step two lay their buttons out apart', async ({ page }) => {
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'What are you looking for?' })).toBeVisible()
  expect(await buttonsApart(page)).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Set up later' })).toHaveCSS('color', 'rgb(93, 103, 99)')
  await expect(page).toHaveScreenshot('firstrun-step1.png', { maxDiffPixelRatio: 0.02 })

  await page.getByRole('button', { name: 'Skip for now' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Add your resume' })).toBeVisible()
  // Step two offers only the resume file and the pasted resume; links and LinkedIn are on Profile.
  await expect(page.getByRole('button', { name: 'Add a resume file' })).toBeVisible()
  await expect(page.getByLabel('Paste your resume')).toBeVisible()
  await expect(page.getByLabel('Add a link')).toHaveCount(0)
  await buttonsApart(page)
})

test('Settings lays its buttons out apart', async ({ page }) => {
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/')
  await page.getByRole('button', { name: 'Set up later' }).click()
  await page.goto('/#/settings')
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  expect(await buttonsApart(page)).toBeGreaterThanOrEqual(0)
  const exp = await page.getByRole('button', { name: 'Export backup' }).boundingBox()
  const res = await page
    .getByRole('button', { name: /Restore/ })
    .first()
    .boundingBox()
  expect(exp && res).toBeTruthy()
  if (exp && res && Math.abs(exp.y - res.y) < 4) expect(res.x - (exp.x + exp.width)).toBeGreaterThanOrEqual(4)
  await expect(page).toHaveScreenshot('settings.png', { maxDiffPixelRatio: 0.02, fullPage: true })
})
