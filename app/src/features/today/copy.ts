// Every user-facing string the today screen shows.

export const confirmFacts = (n: number, company: string) =>
  `Confirm ${n} ${n === 1 ? 'fact' : 'facts'} your resume for ${company} relies on`
export const readFitFor = (role: string, company: string) => `Read the fit for ${role} at ${company}`
export const writeFor = (company: string) => `Write your resume for ${company}`
export const stepAt = (step: string, company: string) => `${step} · ${company}`

export const TODAY = 'Today'
export const NOTHING_NEEDED = 'Nothing needs you right now.'
export const NO_JOBS = "Add a job you're aiming for"
export const ADD_A_JOB = 'Add a job'
export const NO_JOBS_HINT = 'Paste a link or the text of a posting, and CareerOS reads what it asks for.'
