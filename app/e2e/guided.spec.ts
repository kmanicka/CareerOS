// The guided fallback (#334, #512): the chat flag is on in every build, and the local runtime has no chat, so the coach
// uses its set replies, says so once with why, offers the steps that work by hand, and Settings names the mode.
import { expect, test, type Page } from '@playwright/test'
import { expectAccessible } from './axe'
import { seedScript } from './seed'

const log = (page: Page) => page.getByRole('log', { name: 'Conversation' })

test('no chat here: set replies, the notice once with why, by-hand steps, and Settings names the mode', async ({
  page
}) => {
  await page.addInitScript({ content: seedScript('good') })
  await page.goto('/')
  // The note opens the conversation: what is off, why in the diagnostics' words, and where to see more (#517).
  const notice = log(page).getByRole('note')
  await expect(notice).toHaveCount(1)
  await expect(notice).toHaveText(
    'Claude isn’t available in this view, so the coach uses set replies and you can do things by hand. Why: Claude here cannot write coach replies. See Diagnostics in Settings'
  )
  await expect(
    page.getByText('Claude-written replies aren’t available here, so the coach uses set replies.')
  ).toHaveCount(1)
  await expect(log(page).getByText('Before anything else, how are things right now?')).toBeVisible()

  // A question the set replies don't understand gets the by-hand fallback, and Claude is never asked.
  const box = page.getByRole('textbox', { name: 'Message' })
  await box.fill('can you read this job for me')
  await box.press('Enter')
  const byHand = log(page).getByText('I can’t write a full answer in this view, but these steps work here by hand.')
  await expect(byHand.last()).toBeVisible()
  for (const step of ['Open Profile', 'Add a credential', 'Open Jobs'])
    await expect(log(page).getByRole('button', { name: step }).last()).toBeVisible()
  await expect(notice).toHaveCount(1)
  await expectAccessible(page, 'the guided notice')

  // The same words in Claude chat: the card with the prompt to copy (#517).
  await log(page).getByRole('button', { name: 'Ask this in Claude chat' }).click()
  const prompt = log(page).getByRole('textbox', { name: 'The prompt' })
  await expect(prompt).toHaveValue('Use CareerOS to help me with this: can you read this job for me')
  await expectAccessible(page, 'the Claude chat card')

  // See Diagnostics opens Settings with focus on Diagnostics.
  await notice.getByRole('link', { name: 'See Diagnostics in Settings' }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Diagnostics' })).toBeFocused()

  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: /Settings/ })
    .click()
  await expect(page.getByText('Coach replies')).toBeVisible()
  await expect(page.getByText('Set replies: Claude-written replies aren’t available here')).toBeVisible()
})
