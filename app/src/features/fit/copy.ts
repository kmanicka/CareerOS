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
