// Every user-facing string the profile screen shows.

// Reading a resume, a link or a LinkedIn profile
const COULD_NOT_READ = "We couldn't read text from this file"
export const NO_READER =
  "CareerOS couldn't load what it needs to read this file. Check your connection and try again, or paste the text instead."
export const TOO_LONG = "That's too long to read in one go. Paste a shorter section."
export const LINKEDIN_MAY_BE_PARTIAL = 'LinkedIn may not show everything at once. Check your positions.'
export const UNSUPPORTED_FILE = `${COULD_NOT_READ}. We read PDF, Word (.docx) and text files. Paste the text below instead.`
export const SCANNED_FILE = `${COULD_NOT_READ}. If it is a scan, paste the text below instead.`
export const resumeTooShort = (min: number) =>
  `${COULD_NOT_READ}. Paste the whole resume: it needs at least ${min} characters.`
export const STOPPED = 'Stopped. Nothing was added.'
export const someNotRead = (sections: string) => ` Some parts could not be read: ${sections}.`
export const TYPED_SOURCE = 'Typed by you'
export const PASTED_RESUME = 'Pasted resume'
export const PASTED_PAGE = 'Pasted page'
const YOUR_RESUME = 'your resume'
export const YOUR_LINKEDIN = 'your LinkedIn profile'
export const THAT_PAGE = 'that page'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function describeRead(
  name: string,
  d: { added: number; dropped: number; skipped: number; fields?: number },
  where = YOUR_RESUME
): string {
  const parts = [`Added ${plural(d.added, 'record', 'records')} from ${name}. Check each one and confirm it.`]
  if (d.dropped)
    parts.push(
      `${d.dropped} ${d.dropped === 1 ? 'was' : 'were'} left out because ${d.dropped === 1 ? 'its' : 'their'} words aren't in ${where}.`
    )
  if (d.fields)
    parts.push(
      `${plural(d.fields, 'detail was', 'details were')} left out because ${d.fields === 1 ? 'its' : 'their'} words aren't in ${where}.`
    )
  if (d.skipped)
    parts.push(
      `${d.skipped} ${d.skipped === 1 ? 'was' : 'were'} already in your profile or ${d.skipped === 1 ? 'one' : 'ones'} you rejected.`
    )
  return parts.join(' ')
}

// Record fields, by key. A key reads the same in every kind of record.
export const FIELD_LABELS = {
  name: 'Name',
  headline: 'Headline',
  email: 'Email',
  phone: 'Phone',
  location: 'Location',
  organization: 'Organization',
  title: 'Title',
  start: 'Start',
  end: 'End',
  school: 'School',
  degree: 'Degree',
  field: 'Field of study',
  issuer: 'Issuer',
  issued: 'Issued',
  label: 'Label',
  url: 'URL',
  text: 'Achievement'
}

// ProfileScreen
export const PROFILE = 'Profile'
export const INTRO =
  'Add your resume, or a link to your LinkedIn profile or another page of yours. Claude lists what it finds, and you check each fact against the words it came from. Facts you have not confirmed are marked wherever they are used.'
export const confirmAll = (n: number) => `Confirm all ${n}`
export const toConfirm = (source: string, n: number) => `${source}: ${n} to confirm`
export const confirmAllFromSource = (n: number) => `Confirm ${n} from this source`
export const rewordedOneByOne = (n: number) =>
  `${n} reworded by Claude: compare ${n === 1 ? 'it' : 'each'} with its source words and confirm ${n === 1 ? 'it' : 'them'} one by one.`
export const ADD_BY_HAND = 'Add by hand'
export const UNDO = 'Undo'
export const confirmedToast = (n: number, who?: string) =>
  n === 1 && who ? `Confirmed ${who}` : `Confirmed ${n} ${n === 1 ? 'fact' : 'facts'}`
export const rejectedToast = (who: string) => `Rejected ${who}`
export const rejectedList = (n: number) => `Rejected (${n})`
export const REJECTED_HINT = 'Facts you rejected are not used anywhere. Bring one back if you rejected it by mistake.'
export const BRING_BACK = 'Bring back'
export const bringBackLabel = (who: string) => `Bring back ${who}`
export const addByHandLabel = (words: string) => `Add by hand: ${words}`
export const SHOW_LEFT_OUT = 'Show what was left out'
export const NOTHING_YET = 'Nothing here yet'
export const NOTHING_YET_HINT =
  "Add a resume above, or add a fact by hand. Facts you haven't confirmed are marked wherever they're used."
export const PERSON = 'Person'
export const EXPERIENCE = 'Experience'
export const EDUCATION = 'Education'
export const CREDENTIALS = 'Credentials'
export const SKILLS = 'Skills'
export const LINKS = 'Links'
export const NOT_TIED = 'Not tied to a position'

// AddSource
export const ADD_RESUME_FILE = 'Add a resume file'
export const FILE_TYPES = 'PDF, Word (.docx) or text'
export const RESUME_FILE = 'Resume file'
export const PASTE_RESUME = 'Paste your resume'
export const PASTE_RESUME_HINT =
  "Or paste its text here. You'll check each fact it finds; the ones you haven't confirmed are marked wherever they're used."
export const READ_PASTED_TEXT = 'Read pasted text'

// RecordEditor
export const KIND = 'Kind'
export const DATE_HINT = 'YYYY or YYYY-MM'
export const DATE_BAD = 'Use YYYY or YYYY-MM.'
export const DATE_BAD_END = 'Use YYYY or YYYY-MM, or "present".'
export const POSITION = 'Position'
export const CANCEL = 'Cancel'
export const SAVE = 'Save'

// RecordRow
export const TO_CONFIRM = 'To confirm'
export const YOUR_WORDS = 'Your words'
export const IN_YOUR_WORDS = 'Describe in your own words'
export const inYourWordsLabel = (who: string) => `Describe in your own words: ${who}`
export const describes = (what: string) => `Describes: ${what}`
export const plainTitleMeta = (t: string) => `In plain words: ${t}`
export const FACT_AS_IS = 'The fact as it stands'
export const bridgeFor = (req: string) => `Written for: ${req}`
export const BRIDGE_LABEL = 'In your own words'
export const BRIDGE_HINT =
  'Say what you did in the words of the field you are moving to. Add no new figures, names or titles: those must already be in the fact.'
export const PLAIN_TITLE_LABEL = 'Your title in plain words'
export const PLAIN_TITLE_HINT = 'Shown beside your real title, never instead of it. Leave it empty for none.'
export const REWORDED = 'Reworded by Claude'
export const SOURCE_SAYS = 'The source says'
export const notInSource = (words: string) => `Words not in the source: ${words}`
export const CONFIRM = 'Confirm'
export const confirmLabel = (who: string) => `Confirm ${who}`
export const EDIT = 'Edit'
export const editLabel = (who: string) => `Edit ${who}`
export const WHERE_FROM = 'Where this came from'
export const whereFromLabel = (who: string) => `Where this came from: ${who}`
export const REJECT = 'Reject'
export const rejectLabel = (who: string) => `Reject ${who}`
export const fromSource = (name: string | undefined) => `From ${name ?? 'a source that was removed'}`
