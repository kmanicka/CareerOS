// One end-to-end path for each welcome button (#316, PRD v2.1 sections 6.2 and 13). Each test follows its route from
// the button to a job's fit read, its deal-breakers and a way in, except "It's been hard", which pushes no job task.
// Claude's answers come from the fixtures (seed.ts), so no Claude is needed; the people are fictional.
import { expect, test, type Page } from '@playwright/test'
import { expectAccessible } from './axe'
import { docxText } from './docx'
import { fixture, fixturePath, seedScript } from './seed'

const POSTING = fixture('postings/acme-senior-pm.txt')
const ACME = 'Acme · Senior Product Manager, Payments'
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const log = (page: Page) => page.getByRole('log', { name: 'Conversation' })
const said = (page: Page, text: string) => log(page).getByText(text, { exact: false }).last()
/** Reply groups are named after the question they answer, so the newest button of that name is the one to press. */
const reply = (page: Page, name: string) => log(page).getByRole('button', { name, exact: true }).last()

/** Opens Getting started and picks the welcome button; nothing asks where the person is searching (#505). */
async function begin(page: Page, button: string, ack: string, o: { resume?: 'jordan' | 'veteran' } = {}) {
  await page.addInitScript({ content: seedScript('good', o.resume) })
  await page.goto('/')
  await expect(h1(page, 'Getting started')).toBeVisible()
  await reply(page, button).click()
  await expect(said(page, ack)).toBeVisible()
  await expect(said(page, 'Where are you searching?')).toHaveCount(0)
}

/** "Add my resume" opens the file picker itself; the file chosen there is read in the conversation. */
async function addResume(page: Page, file = 'jordan/resume.pdf') {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), reply(page, 'Add my resume').click()])
  await chooser.setFiles(fixturePath(file))
  await expect(log(page).getByText('Facts found').first()).toBeVisible()
}

/** Pastes the Acme posting into the composer, as the person would. */
async function pastePosting(page: Page) {
  const box = page.getByRole('textbox', { name: 'Message' })
  await box.focus()
  await page.evaluate((text) => {
    const data = new DataTransfer()
    data.setData('text/plain', text)
    document.activeElement?.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }))
  }, POSTING)
  await box.fill(POSTING)
  await box.press('Enter')
}

/**
 * The end of every route but one: the posting pasted after "Got a job you're looking at?", read as a job in its own
 * conversation, its deal-breakers answered, the fit read, then the way in as a "who do you know?" note.
 */
async function aJobAndAWayIn(page: Page) {
  await expect(said(page, "Got a job you're looking at? Paste the link or the text.")).toBeVisible()
  await pastePosting(page)
  await reply(page, 'Read this as a job').click()
  await expect(h1(page, ACME)).toBeVisible()
  const asks = log(page).getByRole('group', { name: 'What Acme asks first' })
  await expect(asks).toBeVisible()
  const sponsor = asks.getByRole('button', { name: 'No: Will you need them to sponsor you?' })
  if (await sponsor.count()) await sponsor.click()
  for (const ask of [
    /^Yes: Are you authori[sz]ed to work in /,
    'Yes: Acme lists this: Chicago, IL (hybrid, 2 days in office)',
    'Yes: Acme pays $150,000 - $180,000 plus bonus'
  ]) {
    const yes = asks.getByRole('button', { name: ask, exact: true })
    if (await yes.count()) await yes.click()
  }
  const fit = log(page).locator('.ui-card').filter({ hasText: 'Deal-breakers, checked first' })
  await expect(fit).toBeVisible()
  await expect(fit.getByText(/^(Apply|Apply, with a referral|Skip this one)$/)).toBeVisible()
  await reply(page, 'Draft a “who do you know?” note').click()
  await expect(log(page).getByRole('button', { name: 'Copy' }).last()).toBeVisible()
}

test('Laid off: the First-week plan, the resume, then a job', async ({ page }) => {
  await begin(page, 'Laid off or made redundant', "I'm sorry. A layoff is a lot to take in")
  const plan = page.getByRole('list', { name: 'First-week plan' })
  await expect(plan).toBeVisible()
  await addResume(page)
  await expect(page.getByRole('heading', { name: 'What you want next' })).toBeVisible()
  await plan.getByRole('button', { name: 'Look at a job' }).click()
  await expect(said(page, "Paste the job's link or the posting text here.")).toBeVisible()
  await pastePosting(page)
  await expect(h1(page, ACME)).toBeVisible()
  const asks = log(page).getByRole('group', { name: 'What Acme asks first' })
  await asks.getByRole('button', { name: 'No: Will you need them to sponsor you?' }).click()
  for (const ask of [
    'Are you authorized to work in the US?',
    'Acme lists this: Chicago, IL (hybrid, 2 days in office)',
    'Acme pays $150,000 - $180,000 plus bonus'
  ])
    await asks.getByRole('button', { name: `Yes: ${ask}`, exact: true }).click()
  await expect(log(page).getByText('Apply, with a referral')).toBeVisible()
  await reply(page, 'Draft a “who do you know?” note').click()
  await expect(log(page).getByRole('button', { name: 'Copy' }).last()).toBeVisible()
  await expectAccessible(page, 'Laid off: the job and its way in')
})

test('Still working and looking: the resume, then a job, with nothing about telling the employer', async ({ page }) => {
  await begin(page, 'Still working and looking', 'Nothing here ever contacts your employer.')
  await addResume(page)
  await aJobAndAWayIn(page)
  await page
    .getByRole('navigation', { name: 'Conversations' })
    .getByRole('link', { name: /Getting started/ })
    .click()
  await expect(h1(page, 'Getting started')).toBeVisible()
  // The one line about the employer says nothing contacts them; no line suggests telling them.
  await expect(log(page)).not.toContainText(/\b(tell|inform|let) (your|the) (employer|manager|boss)\b/i)
  await expectAccessible(page, 'Still working: Getting started after the job')
})

test('Changing fields: the resume, Bridge wording, then a suggested role saved as the one they want', async ({
  page
}) => {
  await begin(page, 'Changing fields', 'A change of field starts from the work you have already done')
  await addResume(page)
  const offer = log(page).getByRole('list', { name: 'Roles to describe in your own words' })
  await expect(offer).toBeVisible()
  const aim = log(page)
    .getByRole('button', { name: /^Aim for / })
    .first()
  await expect(aim).toBeVisible()
  const title = (await aim.getAttribute('aria-label'))!.replace(/^Aim for /, '')
  await aim.click()
  await expect(said(page, `You’re aiming for ${title}.`)).toBeVisible()
  await aJobAndAWayIn(page)
  await expectAccessible(page, 'Changing fields: the job and its way in')
})

test('Coming back after a break: the resume, the career break, and its note stays out of the resume', async ({
  page
}) => {
  const NOTE = 'Looked after my father through his chemotherapy'
  await begin(page, 'Coming back after a break', 'Coming back after time away is common')
  await addResume(page)
  await expect(said(page, 'If you want your time away to show, add it as a career break')).toBeVisible()
  await reply(page, 'Add a career break').click()
  const card = log(page).getByRole('form', { name: 'The career break' })
  await card.getByLabel('From (YYYY-MM)').fill('2018-06')
  await card.getByLabel('To (YYYY-MM)').fill('2018-12')
  await card.getByLabel('Private note (optional)').fill(NOTE)
  await log(page).getByRole('button', { name: 'Save career break' }).click()
  await expect(said(page, 'Your career break is saved. Any note stays private.')).toBeVisible()
  // Then the routes back in (#339, #446): four routes, each with what it means.
  const routes = log(page).locator('.ui-card').filter({ hasText: 'Routes people take after a break' })
  await expect(routes).toBeVisible()
  await routes.getByText('What does this mean? A returnship').click()
  await expect(routes.getByText(/A returnship is a paid placement/)).toBeVisible()
  await expectAccessible(page, 'Coming back: the routes back in')
  await aJobAndAWayIn(page)
  await expect(log(page)).not.toContainText(NOTE)

  const fit = log(page).locator('.ui-card').filter({ hasText: 'Deal-breakers, checked first' })
  await fit.getByRole('button', { name: /^Tailor a resume/ }).click()
  await expect(page).toHaveURL(/#\/targets\/tgt_/)
  await page.getByRole('button', { name: 'Write resume' }).click()
  await expect(page.locator('.rlines > *').nth(4)).toBeVisible()
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download Word' }).click()
  ])
  const text = docxText(await download.path())
  expect(text).toContain('Jordan Rivera')
  expect(text).not.toContain('chemotherapy')
  expect(text).not.toContain(NOTE)
  await expectAccessible(page, 'Coming back: the tailored resume')
})

test('Leaving the military: the resume, the word map in Bridge wording, then a clearance as a credential', async ({
  page
}) => {
  await begin(page, 'Leaving the military', 'Your service counts.', { resume: 'veteran' })
  await expect(said(page, 'leave out your service number and anything classified too')).toBeVisible()
  await addResume(page, 'veteran/resume.txt')
  const offer = log(page).getByRole('list', { name: 'Roles to describe in your own words' })
  await offer.getByRole('button', { name: /^Say Platoon Sergeant at United States Army in / }).click()
  // The word map's suggestion changes the words, never what the person did; it is theirs once they save it. A platoon
  // sergeant keeps the scale of the role (#441).
  await log(page)
    .getByRole('button', { name: 'Use the suggestion “operations supervisor” in place of “platoon sergeant”' })
    .click()
  await expect(log(page).getByRole('textbox', { name: 'In your words' })).toHaveValue(/operations supervisor/i)
  await log(page).getByRole('button', { name: 'Save as my words' }).click()
  await expect(said(page, 'Saved as your words.')).toBeVisible()
  await expect(said(page, 'If you hold a security clearance, you can add it as a credential')).toBeVisible()
  await reply(page, 'Add a clearance').click()
  await expect(said(page, 'Write the clearance exactly as you would on an application')).toBeVisible()
  const cred = log(page).getByRole('form', { name: 'The credential' })
  await cred.getByLabel('Name, exactly as written').fill('Secret')
  await log(page).getByRole('button', { name: 'Save credential' }).click()
  await expect(said(page, 'Secret is in your profile now.')).toBeVisible()
  await aJobAndAWayIn(page)
  await expectAccessible(page, 'Leaving the military: the job and its way in')
})

test('New graduate, or new to the country: credentials, the work questions, then a job', async ({ page }) => {
  await begin(page, 'New graduate, or new to the country', 'Starting out, or starting again in a new country')
  await addResume(page)
  await expect(said(page, 'If you hold a licence, a certification or a degree recognised here')).toBeVisible()
  await expect(said(page, 'Employers ask these first. I ask once')).toBeVisible()
  await expect(log(page).getByText('Work permits').last()).toBeVisible()
  await aJobAndAWayIn(page)
  await expectAccessible(page, 'New to the country: the job and its way in')
})

test('Something else: the resume, then a job', async ({ page }) => {
  await begin(page, 'Something else', "That's fine. We can start wherever you like.")
  await addResume(page)
  await aJobAndAWayIn(page)
  await expectAccessible(page, 'Something else: the job and its way in')
})

test('It’s been hard: the fixed acknowledgement and a smaller step, with no job task pushed', async ({ page }) => {
  await begin(page, 'It’s been hard', "I'm sorry it's been hard. We can keep today small: one step, or none at all.")
  await expect(reply(page, 'Just ask a question')).toBeVisible()
  await expect(page.getByRole('list', { name: 'First-week plan' })).toHaveCount(0)
  await expect(log(page)).not.toContainText('Paste the link or the text')
  const box = page.getByRole('textbox', { name: 'Message' })
  await box.fill('Honestly I feel hopeless about all of it.')
  await box.press('Enter')
  await expect(reply(page, 'Show the support lines')).toBeVisible()
  await expect(log(page)).not.toContainText('Paste the link or the text')
  await expectAccessible(page, 'It’s been hard: after a hard message')
})
