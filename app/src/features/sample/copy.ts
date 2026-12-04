// Every user-facing string the sample shows.

export const SAMPLE_LABEL = 'Sample'
export const HOW_MADE =
  "Claude's answers on this page were written ahead of time. CareerOS's code checked them the same way it checks every answer Claude gives you: each resume line against the facts it rests on, and each fit read against the profile."
export const START_OWN = 'Start with your own resume'
export const VERDICT = 'Verdict'
export const WHAT_JOB_ASKS = 'What the job asks for'
export const TAILORED_RESUME = 'Tailored resume'
export const RESUME_INTRO = 'Every line below rests on a fact in the profile. The check kept these lines.'
export const LEFT_OUT = 'Left out by the check'
export const LEFT_OUT_INTRO = 'Claude suggested this line. The check left it out, and says why.'
export const LEFT_TAG = 'Left out'
export const ORIGINAL_FACT = 'The fact it rests on'
export const PROFILE_INTRO = 'The facts every line and every read on this page is checked against.'

// See someone like me (PRD v2.5 section 4, us-tech design): three made-up people in tech, the engineer first.
export const LIKE_ME = 'See someone like me'
const isSample = (who: string, jobs: string) =>
  `This is a sample. ${who} and ${jobs} are made up. Nothing here was sent to Claude, and nothing is saved.`
export const PEOPLE = {
  eng: {
    label: 'A laid-off backend engineer',
    title: 'A sample: Jordan Lee, a backend engineer, made up',
    name: 'Jordan',
    note: isSample('Jordan Lee', 'this job'),
    intro: 'Jordan was a senior backend engineer at a large tech company for eight years, and was laid off in October.'
  },
  pm: {
    label: 'A product manager',
    title: 'A sample: Maya Patel, a product manager, made up',
    name: 'Maya',
    note: isSample('Maya Patel', 'both jobs'),
    intro: 'Maya is a senior product manager in monetization, looking for her next role in billing or pricing.'
  },
  opt: {
    label: 'A new grad on OPT',
    title: 'A sample: Wei Chen, a new grad on OPT, made up',
    name: 'Wei',
    note: isSample('Wei Chen', 'this job'),
    intro: 'Wei finished a master’s in data science this year and is on OPT, looking for a first data engineering job.'
  }
} as const
export const profileOf = (name: string) => `${name}'s profile`
export const FIT_KIND = 'Fit read'
/** A job's title on its fit read, as the design writes it: the role, then the company. */
export const jobTitle = (role: string, company: string) => `${role} at ${company}`
export const DEAL_BREAKERS_FIRST = 'Deal-breakers first'
export const DEAL_BREAKERS = 'Deal-breakers'
