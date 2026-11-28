import type { FitResult, ReqTier, Verdict } from '../../model/types'

// Every user-facing string the job screen and its fit read show.

export const VERDICT_WORDS: Record<Verdict, string> = {
  apply: 'Apply',
  'apply-with-referral': 'Apply, with a referral',
  skip: 'Skip this one'
}
export const RESULT_LABELS: Record<FitResult, string> = {
  met: 'You have this',
  partly: 'Partly',
  transferable: 'Transferable',
  new: 'New to you'
}
export const GROUPS: { tier: Exclude<ReqTier, 'boilerplate'>; heading: string }[] = [
  { tier: 'gate', heading: 'Must have' },
  { tier: 'core', heading: 'Core' },
  { tier: 'listed', heading: 'Also listed' }
]
export const NO_REQUIREMENTS = 'Paste the posting text to get a fit read.'
export const NOTHING_TO_DO = 'Nothing to do'
export const DEFAULT_APPLY = 'Tailor your resume and apply'
export const findReferrer = (company: string) => `Find someone at ${company} who can refer you`
export const answerFirst = (company: string, n: number) =>
  n === 1 ? `Answer a question about a must-have at ${company}` : `Answer ${n} questions about must-haves at ${company}`

// Your words, for a requirement the profile shows only partly or from another field
export const IN_YOUR_WORDS = 'Describe this in your own words'
export const inYourWordsFor = (req: string) => `Describe this in your own words, for: ${req}`

// Must-have questions in the fit read
export const CAN_YOU_MEET = 'Can you meet this?'
export const ANSWER_WORDS = { yes: 'Yes', no: 'No', 'with-sponsorship': 'With sponsorship' } as const
export const answerLabel = (answer: string, req: string) => `${answer}: ${req}`
export const CHANGE_ANSWER = 'Change your answer'
export const changeAnswerLabel = (req: string) => `Change your answer: ${req}`
export const ANSWER_KEPT = 'Your answer is kept for other jobs that ask the same, and never goes on your resume.'

// Your answers (shown in Profile)
export const YOUR_ANSWERS = 'Your answers about must-haves'
export const YOUR_ANSWERS_HINT = 'What you said when a job asked. They decide skips, and never go on your resume.'
export const FORGET = 'Forget'
export const forgetLabel = (asked: string) => `Forget your answer: ${asked}`
export const youSaid = (answer: string) => `You said: ${answer}`

// FitPanel
export const whatSupports = (req: string) => `What supports ${req}`
export const HIDE_SUPPORTS = 'Hide what supports this'
export const SHOW_SUPPORTS = 'What supports this'
export const recordsBehind = (req: string) => `Records behind ${req}`
export const VERDICT = 'Verdict'
export const claudesRead = (reason: string) => `Claude's read: ${reason}`
export const readOn = (date: string) => `Read on ${date}`
export const READ_AGAIN = 'Read again'
export const PROFILE_CHANGED = 'Your profile has changed since this read.'
export const WORK_ON_THESE = 'Work on these'
export const STANDARD_WORDING = 'Standard wording'

// TargetScreen
export const BACK_TO_JOBS = 'Back to jobs'
export const PASTE_POSTING = 'Paste the posting text'
export const READ_PASTED = 'Read pasted posting'
export const GO_TO_PROFILE = 'Go to your profile'
export const READ_THE_FIT = 'Read the fit'
