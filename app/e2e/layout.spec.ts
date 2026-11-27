// Layout sanity for first run and Settings (review B, finding 4): buttons in a row never touch or overlap,
// and nothing on the screen overlaps another button or runs wider than the window. These are geometry
// checks rather than screenshots, so they give the same answer on every system, CI's Linux included.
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

/**
 * The whole screen, scrolled or not, holds together: no two visible buttons overlap, buttons side by side
 * in a row are apart (`buttonsApart`), and no element runs past the window's edges, so there is no
 * sideways scroll.
 */
async function layoutHolds(page: Page) {
  const found = await page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const shown = (el: Element) => {
      const s = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0
    }
    const hidden = (el: Element) => !!el.closest('.sr-only')
    const name = (el: Element) => el.getAttribute('aria-label') || (el.textContent ?? '').trim() || el.tagName
    const buttons = [...document.querySelectorAll('button, .btn, [role="button"]')]
      .filter((b) => shown(b) && !hidden(b))
      // A button inside another (or a .btn wrapping a button) is one control, not two.
      .filter((b, _, all) => !all.some((o) => o !== b && o.contains(b)))
    const overlaps: string[] = []
    for (let i = 0; i < buttons.length; i++)
      for (let j = i + 1; j < buttons.length; j++) {
        const a = buttons[i].getBoundingClientRect()
        const b = buttons[j].getBoundingClientRect()
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (x > 0.5 && y > 0.5) overlaps.push(`${name(buttons[i])} / ${name(buttons[j])}`)
      }
    const tooWide = [...document.body.querySelectorAll('*')]
      .filter((el) => shown(el) && !hidden(el))
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.left < -0.5 || r.right > width + 0.5
      })
      .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`)
    return {
      buttons: buttons.length,
      overlaps,
      tooWide,
      scrollWidth: document.documentElement.scrollWidth,
      width
    }
  })
  expect(found.buttons, 'the screen shows buttons').toBeGreaterThan(0)
  expect(found.overlaps, 'buttons must not overlap').toEqual([])
  expect(found.tooWide, 'nothing may run past the edge of the window').toEqual([])
  expect(found.scrollWidth, 'the page must not scroll sideways').toBeLessThanOrEqual(found.width)
  await buttonsApart(page)
}

test('first run step one and step two lay their buttons out apart', async ({ page }) => {
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'What are you looking for?' })).toBeVisible()
  expect(await buttonsApart(page)).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Set up later' })).toHaveCSS('color', 'rgb(93, 103, 99)')
  await layoutHolds(page)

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
  await layoutHolds(page)
})
