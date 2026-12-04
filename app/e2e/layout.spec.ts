// Layout sanity for Getting started and Settings (review B, finding 4): buttons in a row never touch or overlap,
// and nothing on the screen overlaps another button or runs wider than the window. These are geometry
// checks rather than screenshots, so they give the same answer on every system, CI's Linux included.
import { expect, test, type Page } from '@playwright/test'
import { expectAccessible } from './axe'
import { fixturePath, seedScript } from './seed'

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
    // What can be seen of a button: its box cut to every scrolling ancestor, so a button scrolled out of a
    // conversation's log is not counted as lying under the header.
    const seen = (el: Element) => {
      let r = el.getBoundingClientRect()
      let left = r.left
      let top = r.top
      let right = r.right
      let bottom = r.bottom
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (getComputedStyle(p).overflowY === 'visible' && getComputedStyle(p).overflowX === 'visible') continue
        r = p.getBoundingClientRect()
        left = Math.max(left, r.left)
        top = Math.max(top, r.top)
        right = Math.min(right, r.right)
        bottom = Math.min(bottom, r.bottom)
      }
      return { left, top, right, bottom }
    }
    const overlaps: string[] = []
    for (let i = 0; i < buttons.length; i++)
      for (let j = i + 1; j < buttons.length; j++) {
        const a = seen(buttons[i])
        const b = seen(buttons[j])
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

for (const width of [1280, 375]) {
  test(`Getting started holds together at ${width}px, its cards included`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.addInitScript({ content: seedScript('good') })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1, name: 'Getting started' })).toBeVisible()
    await layoutHolds(page)
    await page.getByRole('button', { name: 'Laid off', exact: true }).click()
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Add my resume' }).click()
    ])
    await chooser.setFiles(fixturePath('jordan/resume.pdf'))
    await expect(page.getByRole('list', { name: 'First-week plan' })).toBeVisible()
    await layoutHolds(page)
    await expectAccessible(page, `Getting started with its cards at ${width}px`)
  })
}

test('Settings lays its buttons out apart', async ({ page }) => {
  await page.addInitScript({ content: seedScript('good') })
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
  await expectAccessible(page, 'Settings')
})

for (const width of [1280, 375]) {
  test(`the sample and the permissions screen hold together at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.addInitScript({ content: seedScript('down') })
    await page.goto('/#/sample')
    await expect(
      page.getByRole('heading', { level: 1, name: 'A sample: Jordan Lee, a backend engineer, made up' })
    ).toBeVisible()
    await layoutHolds(page)
    await page.goto('/#/permissions')
    await expect(page.getByRole('heading', { level: 1, name: 'What CareerOS can do' })).toBeVisible()
    // This screen has links but no buttons, so only the width is checked.
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth
    }))
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
    await expectAccessible(page, `the permissions screen at ${width}px`)
  })
}
