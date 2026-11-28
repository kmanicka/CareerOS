// The built release (release/ served by scripts/preview-release.mjs), with pdf.js, mammoth, docx and pdf-lib
// loading from jsDelivr. Needs network access: run with npm run e2e:release, not part of npm run e2e.
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { fixture, fixturePath, seedScript } from './seed'

const POSTING = fixture('postings/acme-senior-pm.txt')
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

function watch(page: Page) {
  const errors: string[] = []
  const cdn: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('response', (r) => {
    if (r.url().startsWith('https://cdn.jsdelivr.net/') && r.ok()) cdn.push(r.url())
  })
  return { errors, cdn }
}

test('the release boots to the first-run screen with no console errors', async ({ page }) => {
  const seen = watch(page)
  await page.goto('/')
  await expect(page).toHaveTitle('CareerOS')
  await expect(h1(page, 'What are you looking for?')).toBeVisible()
  expect(seen.errors).toEqual([])
})

test('the release reads a PDF and a Word file and makes Word and PDF files through the CDN libraries', async ({
  page
}) => {
  const seen = watch(page)
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/')

  await expect(h1(page, 'What are you looking for?')).toBeVisible()
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await expect(h1(page, 'Add your resume')).toBeVisible()
  await page.getByLabel('Resume file').setInputFiles(fixturePath('jordan/resume.pdf'))

  await expect(h1(page, 'Add one job')).toBeVisible()
  await page.getByLabel('Paste the job posting').fill(POSTING)
  await page.getByRole('button', { name: 'Read pasted posting' }).click()
  await expect(page).toHaveURL(/#\/targets\/tgt_/)
  await expect(page.getByText('Apply, with a referral')).toBeVisible()

  await page.getByRole('button', { name: 'Write resume' }).click()
  await expect(page.locator('.rlines > *').nth(4)).toBeVisible()
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const [word] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download Word' }).click()
  ])
  expect(word.suggestedFilename()).toBe('Jordan-Rivera-Acme-resume.docx')
  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click()
  ])
  expect(pdf.suggestedFilename()).toBe('Jordan-Rivera-Acme-resume.pdf')
  const bytes = async (d: typeof word) => readFileSync(await d.path())
  expect((await bytes(word)).subarray(0, 2).toString('latin1')).toBe('PK') // a Word file is a zip
  expect((await bytes(pdf)).subarray(0, 5).toString('latin1')).toBe('%PDF-')
  await page.keyboard.press('Escape')

  await page.goto('/#/profile')
  await page.getByLabel('Resume file').setInputFiles(fixturePath('jordan/resume.docx'))
  await expect(page.getByText(/from resume\.docx/)).toBeVisible()

  for (const lib of ['pdfjs-dist@', 'pdf.worker.min.mjs', 'mammoth@', 'docx@', 'pdf-lib@']) {
    expect(
      seen.cdn.some((u) => u.includes(lib)),
      `no successful jsDelivr load of ${lib}`
    ).toBe(true)
  }
  expect(seen.errors).toEqual([])
})

test('with jsDelivr blocked, reading a PDF says so plainly', async ({ page }) => {
  await page.route('https://cdn.jsdelivr.net/**', (r) => r.abort())
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/')
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await page.getByLabel('Resume file').setInputFiles(fixturePath('jordan/resume.pdf'))
  await expect(
    page.getByText(
      "CareerOS couldn't load what it needs to read this file. Check your connection and try again, or paste the text instead."
    )
  ).toBeVisible()
  await expect(h1(page, 'Add your resume')).toBeVisible()
})

test('with app.js missing, the page explains after a while instead of waiting forever', async ({ page }) => {
  await page.route('**/app.js', (r) => r.fulfill({ status: 404, body: 'Not found' }))
  await page.goto('/')
  const late = page.getByText('This is taking longer than it should. Reload the page.', { exact: false })
  await expect(page.getByText('Opening CareerOS…')).toBeVisible()
  await expect(late).toHaveCSS('visibility', 'hidden')
  await expect(late).toBeHidden()
  await expect(late).toHaveCSS('visibility', 'visible', { timeout: 15_000 })
})

test('with an app.js the page was not built with, the app does not run and the page explains', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('**/app.js', async (r) => {
    const res = await r.fetch()
    r.fulfill({ response: res, body: (await res.text()) + '\n// changed\n' })
  })
  await page.goto('/')
  const late = page.getByText('the app files may be missing or may not match this page', { exact: false })
  await expect(late).toHaveCSS('visibility', 'visible', { timeout: 15_000 })
  await expect(page.getByText('Opening CareerOS…')).toBeVisible()
  await expect(h1(page, 'What are you looking for?')).toHaveCount(0)
})

test('with an app.css the page was not built with, the styles are not applied', async ({ page }) => {
  await page.route('**/app.css', async (r) => {
    const res = await r.fetch()
    r.fulfill({ response: res, body: (await res.text()) + '\nbody { background: red !important; }\n' })
  })
  await page.goto('/')
  await expect(h1(page, 'What are you looking for?')).toBeVisible()
  await expect(page.locator('body')).not.toHaveCSS('background-color', 'rgb(255, 0, 0)')
})

test('in a working copy the late paragraph is gone once the app starts', async ({ page }) => {
  await page.goto('/')
  await expect(h1(page, 'What are you looking for?')).toBeVisible()
  await expect(page.getByText('This is taking longer than it should.', { exact: false })).toHaveCount(0)
})

test('with no Claude host the release says it cannot reach the saved data, and never runs on memory alone', async ({
  page
}) => {
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/?nohost')
  await expect(
    page.getByText("CareerOS can't reach your saved data here. Open it in the Claude app and try again.")
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('the release has no component gallery: its address goes on like Today', async ({ page }) => {
  await page.goto('/#/gallery')
  await expect(h1(page, 'What are you looking for?')).toBeVisible()
  await expect(page.locator('[data-theme]')).toHaveCount(0)
})
