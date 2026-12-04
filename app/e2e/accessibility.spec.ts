// The axe check on each main screen (#269), at desktop and phone widths, with Today and a conversation in both
// themes. The seeded answers (seed.ts) give the screens real content: a read resume and a job with a fit read.
import { expect, test, type Page } from '@playwright/test'
import { expectAccessible } from './axe'
import { fixture, fixturePath, seedScript } from './seed'

const POSTING = fixture('postings/acme-senior-pm.txt')
const JOB = 'Acme · Senior Product Manager, Payments'
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const log = (page: Page) => page.getByRole('log', { name: 'Conversation' })
const reply = (page: Page, name: string) => log(page).getByRole('button', { name, exact: true }).last()

/**
 * Runs the check in light and then dark, and leaves the page in light. Motion is reduced so colours switch at once:
 * axe reads contrast as it is that moment, and a colour still fading to the new theme is not one a person settles on.
 * Before axe runs, the theme must be in place (matchMedia agrees) and no CSS transition may still be running (#377).
 */
async function inBothThemes(page: Page, name: string) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await expect
      .poll(() =>
        page.evaluate(
          (dark) =>
            matchMedia('(prefers-color-scheme: dark)').matches === dark &&
            !document.getAnimations().some((a) => a instanceof CSSTransition && a.playState === 'running'),
          colorScheme === 'dark'
        )
      )
      .toBe(true)
    await expectAccessible(page, `${name} (${colorScheme})`)
  }
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
}

/**
 * From the First-week plan, reads the Acme posting in its own conversation and answers its deal-breakers, so the job
 * has a fit read.
 */
async function readAcme(page: Page) {
  await page.goto('/#/c/conv_start')
  await page.getByRole('list', { name: 'First-week plan' }).getByRole('button', { name: 'Look at a job' }).click()
  await expect(log(page).getByText("Paste the job's link or the posting text here.")).toBeVisible()
  const box = page.getByRole('textbox', { name: 'Message' })
  await box.focus()
  await page.evaluate((text) => {
    const data = new DataTransfer()
    data.setData('text/plain', text)
    document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
  }, POSTING)
  await box.fill(POSTING)
  await box.press('Enter')
  await expect(h1(page, JOB)).toBeVisible()
  const asks = log(page).getByRole('group', { name: 'What Acme asks first' })
  await asks.getByRole('button', { name: 'No: Will you need them to sponsor you?' }).click()
  for (const ask of [
    'Are you authorized to work in the US?',
    'Acme lists this: Chicago, IL (hybrid, 2 days in office)',
    'Acme pays $150,000 - $180,000 plus bonus'
  ])
    await asks.getByRole('button', { name: `Yes: ${ask}`, exact: true }).click()
  await expect(log(page).getByText('Apply, with a referral')).toBeVisible()
}

for (const [label, viewport] of [
  ['desktop', { width: 1280, height: 800 }],
  ['phone', { width: 375, height: 812 }]
] as const) {
  test(`the main screens pass the axe check at ${label} width`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
    await page.addInitScript({ content: seedScript('good') })

    await page.goto('/#/start')
    await expect(h1(page, 'Getting started')).toBeVisible()
    await expect(log(page).getByText('Before anything else, how are things right now?')).toBeVisible()
    await expectAccessible(page, 'Getting started')

    // A coach message with a card: Facts found, after the resume is read.
    await reply(page, 'Laid off').click()
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), reply(page, 'Add my resume').click()])
    await chooser.setFiles(fixturePath('jordan/resume.pdf'))
    await expect(log(page).getByText('Facts found')).toBeVisible()
    await inBothThemes(page, 'The conversation with Facts found')

    // Details, opened from a fact in the card. On a phone the facts start folded behind "Show the N facts" (#432).
    const fold = log(page)
      .getByText(/^Show the (\d+ facts|fact)$/)
      .first()
    if (await fold.isVisible()) await fold.click()
    await log(page)
      .getByRole('button', { name: /^Edit .* in Details$/ })
      .first()
      .click()
    await expect(page.getByRole(viewport.width < 1200 ? 'dialog' : 'complementary', { name: 'Fact' })).toBeVisible()
    await expectAccessible(page, 'Details open')
    await page.getByRole('button', { name: 'Close Details' }).click()

    await page.goto('/#/today')
    await expect(h1(page, 'Today')).toBeVisible()
    await inBothThemes(page, 'Today')

    await readAcme(page)
    await page.goto('/#/targets')
    await expect(h1(page, 'Jobs')).toBeVisible()
    await expectAccessible(page, 'Jobs')

    await page.locator('#content').getByRole('link', { name: JOB }).first().click()
    await expect(h1(page, JOB)).toBeVisible()
    await expectAccessible(page, 'A job with a fit read')

    await page.goto('/#/profile')
    await expect(h1(page, 'Profile')).toBeVisible()
    await expectAccessible(page, 'Profile')

    // Settings holds Feedback since 2.5 (#511).
    await page.goto('/#/settings')
    await expect(h1(page, 'Settings')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Feedback' })).toBeVisible()
    await expectAccessible(page, 'Settings')

    // The 2.5 pages: Learn with no path yet (#530); Network with no one yet (#524); Coaches and a coach's page are built
    // (#520), and the coach editor and its templates (#521).
    for (const [hash, name] of [
      ['#/network', 'Network'],
      ['#/learn', 'Learn'],
      ['#/coaches', 'Coaches'],
      ['#/coaches/networking', 'Networking coach'],
      ['#/coaches/networking/edit', 'Networking coach Built-in'],
      ['#/coaches/new', 'New coach']
    ] as const) {
      await page.goto(`/${hash}`)
      await expect(h1(page, name)).toBeVisible()
      await expectAccessible(page, name)
    }

    // On a phone, the bottom bar with More open, in both themes.
    if (viewport.width < 768) {
      const bar = page.getByRole('navigation', { name: 'Main sections' })
      await bar.getByRole('button', { name: /^More/ }).click()
      await expect(bar.getByRole('menu')).toBeVisible()
      await inBothThemes(page, 'More open')
    }
  })
}

// The Network tab (#524): the Add a contact form with a problem, each view and a contact's page pass the axe check
// in both themes, at desktop and phone widths, with the form used from the keyboard.
for (const [label, viewport] of [
  ['desktop', { width: 1280, height: 800 }],
  ['phone', { width: 375, height: 812 }]
] as const) {
  test(`the Network tab passes the axe check at ${label} width`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
    await page.addInitScript({ content: seedScript('good') })
    await page.goto('/#/network')
    await expect(page.getByText('No one here yet')).toBeVisible()
    await page.getByRole('button', { name: 'Add a contact' }).click()
    const form = page.getByRole('dialog', { name: 'Add a contact' })
    await expect(form.getByRole('textbox', { name: 'Name' })).toBeFocused()
    await page.keyboard.type('Priya Shah')
    await form.getByRole('button', { name: 'Add contact' }).click()
    await expect(form.getByRole('textbox', { name: 'Company' })).toBeFocused()
    await expect(form.getByText('A contact needs a company. Add where Priya works.')).toBeVisible()
    await inBothThemes(page, 'Add a contact with a problem')
    await page.keyboard.type('Stripe')
    await form.getByRole('textbox', { name: 'Role' }).fill('Staff Engineer')
    await form.getByLabel('Relationship').selectOption('Former colleague')
    await form.getByRole('radio', { name: 'Know well' }).check()
    await form.getByRole('textbox', { name: 'Next step (optional)' }).fill('Ask about the Payments role')
    await form.getByLabel('By').fill(new Date().toISOString().slice(0, 10))
    await form.getByRole('textbox', { name: 'Tags (up to 5)' }).fill('payments')
    await form.getByRole('textbox', { name: 'Tags (up to 5)' }).press('Enter')
    await form.getByRole('textbox', { name: 'Private note' }).fill('Prefers email.')
    await form.getByRole('button', { name: 'Add contact' }).click()
    await expect(h1(page, 'Priya Shah')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Private note' })).toContainText('Prefers email.')
    await inBothThemes(page, "A contact's page")

    // Log an interaction (#525): the drawer with a problem, then saved, and the log on the page.
    await page.getByRole('button', { name: 'Log an interaction' }).click()
    const log = page.getByRole('dialog', { name: 'Log an interaction with Priya Shah' })
    await log.getByRole('button', { name: 'Save to the log' }).click()
    await expect(log.getByText('Pick what happened.')).toBeVisible()
    await expect(log.getByRole('radio', { name: 'Messaged' })).toBeFocused()
    await inBothThemes(page, 'Log an interaction with a problem')
    await log.getByRole('radio', { name: 'Call or coffee' }).check()
    await log.getByRole('textbox', { name: 'Short note (optional)' }).fill('Coffee near the office.')
    await log.getByRole('button', { name: 'Save to the log' }).click()
    await expect(page.getByRole('group', { name: 'Interactions' })).toContainText('Coffee near the office.')
    await expectAccessible(page, "A contact's page with a log")

    await page.getByRole('link', { name: 'Network' }).first().click()
    await expect(h1(page, 'Network')).toBeVisible()
    for (const view of ['Due this week', 'Warm', 'By company', 'All']) {
      await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: view }).click()
      await expect(page.getByRole('link', { name: 'Priya Shah' }).first()).toBeVisible()
      await expectAccessible(page, `Network: ${view}`)
    }

    // This week (#526): an intro with no thank-you is a step; Done logs the thank-you, and the step offers Undo.
    await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Due this week' }).click()
    await page.getByRole('button', { name: 'Log it for Priya Shah' }).click()
    const intro = page.getByRole('dialog', { name: 'Log an interaction with Priya Shah' })
    await intro.getByRole('radio', { name: 'Intro made' }).check()
    await intro.getByRole('button', { name: 'Save to the log' }).click()
    const week = page.getByRole('group', { name: 'This week' })
    await expect(week.getByRole('button', { name: 'Done: thanked Priya Shah' })).toBeVisible()
    await inBothThemes(page, 'This week')
    await week.getByRole('button', { name: 'Done: thanked Priya Shah' }).click()
    const thanks = page.getByRole('dialog', { name: 'Log an interaction with Priya Shah' })
    await expect(thanks.getByRole('radio', { name: 'Thank-you sent' })).toBeChecked()
    await thanks.getByRole('button', { name: 'Save to the log' }).click()
    await expect(week.getByRole('button', { name: /^Undo: Logged for Priya Shah: Thank-you sent/ })).toBeFocused()
    await expectAccessible(page, 'This week after Done')

    // Events (#527): Add an event with a link problem, Priya picked to follow up with from the keyboard, then the list.
    await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Events' }).click()
    await page.getByRole('button', { name: 'Add an event' }).click()
    const ev = page.getByRole('dialog', { name: 'Add an event' })
    await expect(ev.getByRole('textbox', { name: 'Name' })).toBeFocused()
    await page.keyboard.type('Berkeley EECS alumni mixer')
    await ev.getByLabel('Kind').selectOption('Alumni event')
    await ev.getByLabel('Date', { exact: true }).fill('2026-11-20')
    await ev.getByRole('textbox', { name: 'Link (optional)' }).fill('alumni.berkeley.edu/events')
    await ev.getByRole('radio', { name: 'Went' }).check()
    await ev.getByRole('combobox', { name: 'Follow up with' }).fill('pri')
    await expect(ev.getByRole('option', { name: /Priya Shah/ })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(ev.getByRole('button', { name: 'Remove Priya Shah' })).toBeVisible()
    await ev.getByRole('button', { name: 'Add event' }).click()
    await expect(ev.getByText('A link needs to start with https://')).toBeVisible()
    await expect(ev.getByRole('textbox', { name: 'Link (optional)' })).toBeFocused()
    await inBothThemes(page, 'Add an event with a problem')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('https://alumni.berkeley.edu/events')
    await ev.getByRole('button', { name: 'Add event' }).click()
    await expect(page.getByRole('button', { name: 'Add an event' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Edit Berkeley EECS alumni mixer' })).toBeVisible()
    await inBothThemes(page, 'Network: Events')
  })

  // Import LinkedIn connections (#528): choosing the file, a wrong file, the pick list with one picked, and the result.
  test(`the LinkedIn import passes the axe check at ${label} width`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
    await page.addInitScript({ content: seedScript('good') })
    await page.goto('/#/network')
    await page.getByRole('link', { name: 'Import from LinkedIn' }).click()
    await expect(h1(page, 'Import LinkedIn connections')).toBeVisible()
    const file = page.getByLabel('Connections file')
    await file.setInputFiles({ name: 'Messages.csv', mimeType: 'text/csv', buffer: Buffer.from('From,To\nme,you') })
    await expect(page.getByRole('alert')).toContainText("Messages.csv isn't LinkedIn's connections file.")
    await inBothThemes(page, 'LinkedIn import: the wrong file')
    const csv = [
      'Notes:',
      '"Some email addresses may be missing."',
      '',
      'First Name,Last Name,URL,Email Address,Company,Position,Connected On',
      'Ana,Ruiz,https://www.linkedin.com/in/ana,,Airbnb,Senior Backend Engineer,15 Jul 2024',
      'Grace,Liu,https://www.linkedin.com/in/grace,,Acme,"Engineering Manager, Payments",04 Apr 2022'
    ].join('\n')
    await file.setInputFiles({ name: 'Connections.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await expect(h1(page, 'Pick who to import')).toBeVisible()
    await inBothThemes(page, 'LinkedIn import: nothing picked')
    await page.getByRole('checkbox', { name: 'Pick Grace Liu, Acme' }).check()
    await expect(page.getByRole('button', { name: 'Import 1 person' })).toBeVisible()
    await inBothThemes(page, 'LinkedIn import: one picked')
    await page.getByRole('button', { name: 'Import 1 person' }).click()
    await expect(h1(page, 'Added 1 person to your network')).toBeFocused()
    await expectAccessible(page, 'LinkedIn import: imported')
  })
}

// The coach editor (#521): a template's editor with Weekly picked (the request to give Claude), its error summary,
// and a built-in coach's Reset to default confirm pass the axe check in both themes.
test('the coach editor passes the axe check', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/#/coaches/new')
  await page.getByRole('button', { name: 'Start from System design prep' }).click()
  await page.getByRole('button', { name: 'Weekly' }).click()
  await expect(page.getByRole('group', { name: 'Request to give Claude' })).toBeVisible()
  await page.getByRole('textbox', { name: 'Name' }).fill('')
  await page.getByRole('button', { name: 'Save coach' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await inBothThemes(page, 'The coach editor with Weekly and problems')
  await page.goto('/#/coaches/networking/edit')
  await page.getByRole('button', { name: 'Reset to default' }).click()
  await expect(page.getByRole('button', { name: 'Keep my changes' })).toBeFocused()
  await inBothThemes(page, 'A built-in coach with Reset to default')
})

// The 2.1 cards (#359): a story, a mock interview, interview prep, an outreach plan and offers pass the axe check in
// both themes, reached the way a person reaches them with set replies.
test('the 2.1 cards pass the axe check', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/#/start')
  await reply(page, 'Laid off').click()
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), reply(page, 'Add my resume').click()])
  await chooser.setFiles(fixturePath('jordan/resume.pdf'))
  await expect(log(page).getByText('Facts found')).toBeVisible()
  // A story rests only on confirmed facts: confirm each group the card offers.
  for (let i = 0; i < 12; i++) {
    const confirm = log(page)
      .getByRole('button', { name: /^Confirm group/ })
      .first()
    if (!(await confirm.isVisible().catch(() => false))) break
    await confirm.click()
  }
  await readAcme(page)
  const box = page.getByRole('textbox', { name: 'Message' })
  const say = async (words: string) => {
    await box.fill(words)
    await box.press('Enter')
  }

  // Prep for this job, in its own conversation.
  await say('interview prep please')
  await expect(log(page).getByText('Interview prep').first()).toBeVisible()
  await inBothThemes(page, 'Interview prep')

  // A story and a mock interview with the Interview coach.
  await page.goto('/#/c/new?coach=interview')
  await say('build me a story about raising conversion')
  await expect(log(page).getByRole('button', { name: 'Save story' })).toBeVisible()
  await inBothThemes(page, 'A Story card')
  await say('give me a mock interview')
  await expect(log(page).getByRole('textbox', { name: 'Your answer' })).toBeVisible()
  await inBothThemes(page, 'A Mock interview card')

  // An outreach plan with the Networking coach.
  await page.goto('/#/c/new?coach=networking')
  await say('make me an outreach plan')
  await expect(log(page).getByText('Your next step to reach someone')).toBeVisible()
  await inBothThemes(page, 'An Outreach plan card')

  // Offers with the Career coach.
  await page.goto('/#/c/new')
  await say('can you compare my offers?')
  await expect(log(page).getByRole('button', { name: 'Save offer' })).toBeVisible()
  await inBothThemes(page, 'The Offers and Add an offer cards')
  // Levels and total compensation (#509): an offer saved from the form, then the table of figures and sums.
  const form = log(page).getByRole('group', { name: 'Add an offer' }).last()
  await form.getByLabel('Company').fill('Stripe')
  await form.getByLabel('Level (optional)').fill('L4')
  await form.getByLabel('Amount a year, in US dollars').fill('235000')
  await form.getByLabel('Percent of base').fill('10')
  await form.getByLabel('Grant value, as the letter says it, in US dollars').fill('520000')
  await form.getByRole('button', { name: 'Save offer' }).click()
  await expect(log(page).getByRole('table', { name: /Your offers side by side/ })).toBeVisible()
  await expect(log(page).getByRole('cell', { name: '$1,554,000' })).toBeVisible()
  await inBothThemes(page, 'The offers table')
})

// Learn (#530): a 2.2 learning plan comes up as a path after the format 4 migration. Its page, with Change hours a week
// and Add a link each showing a problem, its card in the conversation, Learn with the path in progress, and Add to the
// log and a fact it offers (#531), and What to learn next with Make a path (#532) pass the axe check in both themes,
// used from the keyboard.
test('Learn and a learning path pass the axe check', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/#/settings')
  await page.getByLabel('Backup file').setInputFiles(fixturePath('backups/careeros-2.2-learning.json'))
  await page.getByRole('group', { name: 'Restore backup' }).getByRole('button', { name: 'Restore' }).click()
  await expect(page.locator('#content').getByText('Restored.')).toBeVisible()

  await page.goto('/#/learn')
  await expect(h1(page, 'Learn')).toBeVisible()
  const paths = page.getByRole('group', { name: 'Paths in progress' })
  await expect(paths.getByText(/Search step this week:/)).toBeVisible()
  const next = page.getByRole('group', { name: 'What to learn next' })
  await expect(next.getByRole('heading', { level: 3, name: 'Kubernetes' })).toBeVisible()
  await inBothThemes(page, 'Learn with a path')
  await paths.getByRole('link', { name: 'Comfort with SQL and dashboards' }).click()
  await expect(h1(page, 'Comfort with SQL and dashboards')).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Steps, week by week' })).toBeVisible()
  await inBothThemes(page, "A learning path's page")

  // From the keyboard: tick a step, then Change and Add a link, each with a problem.
  const step = page.getByRole('group', { name: 'Steps, week by week' }).getByRole('checkbox').first()
  await step.focus()
  await page.keyboard.press('Space')
  await expect(step).toBeChecked()
  await page.getByRole('button', { name: 'Change hours a week' }).click()
  await expect(page.getByRole('textbox', { name: 'Hours a week' })).toBeFocused()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('0')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Enter a whole number of hours from 1 to 60.')).toBeVisible()
  await page.getByRole('button', { name: 'Add a link' }).click()
  const add = page.getByRole('form', { name: 'Add a link' })
  await add.getByLabel('Link').fill('example.com/notes')
  await add.getByRole('button', { name: 'Add the link' }).click()
  await expect(add.getByText(/Use a full address that starts with https:/)).toBeVisible()
  await inBothThemes(page, 'A path with two problems')
  await add.getByLabel('Link').fill('https://example.com/notes')
  await add.getByRole('button', { name: 'Add the link' }).click()
  await expect(page.getByRole('link', { name: /example.com\/notes/ })).toBeVisible()

  // The learning log (#531): Add to the log from the keyboard, with a link to fix, then a finished outcome offered as
  // a fact, which waits for the person's OK.
  await page.goto('/#/learn')
  await expect(h1(page, 'Learn')).toBeVisible()
  await page.getByRole('button', { name: 'Add to the log' }).first().click()
  const add2 = page.getByRole('dialog', { name: 'Add to the log' })
  await expect(add2.getByLabel('Date')).toBeFocused()
  await add2.getByLabel('Hours').fill('2.5')
  await add2.getByLabel('What you learned or built').fill('Built a dashboard of my job search in SQL.')
  await add2.getByLabel('Link (optional)').fill('github.com/me/dash')
  await add2.getByRole('checkbox', { name: /offer it as a fact/ }).check()
  await add2.getByRole('button', { name: 'Save to the log' }).click()
  await expect(add2.getByText('A link needs to start with https://')).toBeVisible()
  await expect(add2.getByLabel('Link (optional)')).toBeFocused()
  await inBothThemes(page, 'Add to the log with a problem')
  await add2.getByLabel('Link (optional)').fill('https://github.com/me/dash')
  await page.keyboard.press('Enter')
  const offered = page.getByRole('group', { name: 'Offered as a fact, needs your OK' })
  await expect(offered.getByRole('button', { name: 'Confirm the fact' })).toBeVisible()
  await inBothThemes(page, 'Learn with a fact that needs your OK')

  // Today shows the path's week, with the tick made on its page.
  await page.goto('/#/today')
  await expect(h1(page, 'Today')).toBeVisible()
  await expect(page.getByText('Learning path')).toBeVisible()
  await inBothThemes(page, 'Today with a learning path')

  // What to learn next (#532): Make a path from the keyboard opens the new path.
  await page.goto('/#/learn')
  await page.getByRole('button', { name: 'Make a path for Kubernetes' }).focus()
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Kubernetes')).toBeVisible()
})

// From Claude on Today (#534): items Claude left in the inbox, grouped by kind, in both themes at desktop and phone
// widths; Save to Jobs adds the job, Add to Network opens the event filled in, and Dismiss deletes with Undo.
for (const [label, viewport] of [
  ['desktop', { width: 1280, height: 800 }],
  ['phone', { width: 375, height: 812 }]
] as const) {
  test(`From Claude passes the axe check, with Accept and Dismiss, at ${label} width`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
    await page.addInitScript({ content: seedScript('good') })
    const at = new Date().toISOString()
    const base = { at, via: 'chat' }
    const backup = JSON.parse(fixture('backups/careeros-2.2-learning.json'))
    // A briefing's Due is code's (#541): Sam's next step, due in two days, is its row.
    const soon = new Date(Date.now() + 2 * 86_400_000)
    const day = [soon.getFullYear(), soon.getMonth() + 1, soon.getDate()]
      .map((n) => String(n).padStart(2, '0'))
      .join('-')
    for (const c of backup.contacts ?? []) if (c.id === 'contact_sam') c.nextStep = { text: 'Follow up', due: day }
    backup.inbox = [
      {
        ...base,
        id: 'job_1',
        kind: 'job',
        company: 'Globex',
        role: 'Senior Product Manager, Payments',
        location: 'Remote in the US',
        link: 'https://globex.example.com/jobs/1',
        says: 'Experience with usage-based pricing.'
      },
      { ...base, id: 'step_1', kind: 'contactStep', contactId: 'contact_sam', step: 'reconnect' },
      { ...base, id: 'res_1', kind: 'resource', title: 'SQL for analysts', link: 'https://example.com/sql' },
      {
        ...base,
        id: 'note_1',
        kind: 'note',
        coach: 'career',
        text: 'Lead with the usage-based pricing you launched. [f:rec_ach] You were the best manager there.'
      },
      {
        ...base,
        id: 'ev_1',
        kind: 'event',
        name: 'Payments product meetup',
        eventKind: 'meetup',
        date: '2026-12-10',
        link: 'https://example.com/meetup'
      },
      // #538: a coach's briefing, which finds the Globex job.
      {
        at,
        via: 'schedule',
        id: 'sched-briefing-1',
        kind: 'briefing',
        coach: 'networking',
        due: [],
        next: [{ action: 'openJob', target: 'tgt_acme', why: 'A short look keeps the Acme role moving.' }],
        found: ['job_1']
      }
    ]
    // #538: the Career coach runs every day two hours ago, set up 30 hours ago, and has left no briefing.
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000)
    const two = ago(2)
    backup.coaches = [
      {
        id: 'career',
        builtIn: true,
        name: 'Career coach',
        purpose: 'Jobs, networking, resume, the first week',
        voice: { preset: 'warm' },
        charter: '',
        toolGroups: ['jobs'],
        reads: ['jobs'],
        enabled: true,
        schedule: {
          every: 'daily',
          time: `${String(two.getHours()).padStart(2, '0')}:${String(two.getMinutes()).padStart(2, '0')}`
        },
        scheduledTaskId: 'careeros-career',
        updatedAt: ago(30).toISOString()
      }
    ]
    await page.goto('/#/settings')
    await page.getByLabel('Backup file').setInputFiles({
      name: 'careeros-inbox.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(backup))
    })
    await page.getByRole('group', { name: 'Restore backup' }).getByRole('button', { name: 'Restore' }).click()
    await expect(page.locator('#content').getByText('Restored.')).toBeVisible()

    await page.goto('/#/today')
    const from = page.getByRole('region', { name: 'From Claude' })
    await expect(from.getByRole('heading', { level: 3 })).toHaveText([
      'Jobs found',
      'Contact steps',
      'Resources',
      'Notes',
      'Events'
    ])
    await from.getByText('Part of this was left out. See why.').click()
    await inBothThemes(page, 'From Claude')

    // #538: the run that left no briefing is a note; the briefing is its own card, and Done takes it off Today.
    const missed = page.getByRole('main').getByRole('note')
    await expect(missed.getByText(/briefing from the Career coach didn’t run\./)).toBeVisible()
    const brief = page.getByRole('region', { name: /^Your \w+ briefing$/ })
    await expect(brief.getByText('Follow up with Sam Okafor at Acme')).toBeVisible()
    await inBothThemes(page, 'A briefing and a missed run on Today')
    await brief.getByRole('button', { name: 'Done with this briefing' }).click()
    await expect(brief).toHaveCount(0)
    await missed.getByRole('button', { name: 'Not now' }).click()
    await expect(missed).toHaveCount(0)

    // Accept: the job is saved to Jobs and the item becomes a line with a way to it.
    await from.getByRole('button', { name: /^Save to Jobs/ }).click()
    await expect(from.getByText('Saved to Jobs:')).toBeVisible()
    await expect(page.getByText('Saved the Globex job to Jobs. You can also remove it there.')).toBeVisible()

    // An event opens Add an event, filled in, and is saved only from there.
    await from.getByRole('button', { name: /^Add to Network/ }).click()
    const ev = page.getByRole('dialog', { name: 'Add an event' })
    await expect(ev.getByRole('textbox', { name: 'Name' })).toHaveValue('Payments product meetup')
    await inBothThemes(page, 'From Claude: Add an event')
    await ev.getByRole('button', { name: 'Add event' }).click()
    await expect(from.getByText('Added to Network:')).toBeVisible()

    // Dismiss deletes the item; Undo puts it back, with focus on it.
    await from.getByRole('button', { name: /^Dismiss: Reconnect with Sam Okafor/ }).click()
    await expect(from.getByRole('button', { name: /^Add to This week/ })).toHaveCount(0)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(from.getByRole('button', { name: /^Add to This week/ })).toBeFocused()
    // The count beside Today: the step, the resource and the note are still new.
    await expect(page.getByRole('link', { name: 'Today, 3 new from Claude', exact: true }).first()).toBeVisible()
    await inBothThemes(page, 'From Claude after Accept and Undo')

    await page.goto('/#/targets')
    await expect(
      page
        .locator('#content')
        .getByText(/Globex/)
        .first()
    ).toBeVisible()
  })
}
