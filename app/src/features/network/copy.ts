// Every user-facing string the Network tab and a contact's page show (docs/design/2.5/network.html).
import type { InteractionKind, NetworkEvent, Relationship, Warmth } from '../../model/types'
import { MAX_CONTACTS, MAX_EVENTS, NETWORK_LIMITS } from '../../runtime/limits'
import type { WeekKind } from '../../domain/week'
import { INTERACTION_WORDS, monthDay, reasonWords } from '../messages'
import type { EventKind, Going } from './events'
import type { Sort, View } from './network'

export const NETWORK = 'Network'
export const NETWORK_LEDE = 'The people you know, and one next step with each. CareerOS keeps only the people you add.'
export const ADD_CONTACT = 'Add a contact'
export const AT_LIMIT = `You have ${MAX_CONTACTS} contacts, the most CareerOS keeps. Remove someone to add another.`
export const READING = 'Reading your contacts…'
export const NETWORK_FAILED = "CareerOS couldn't read your contacts. Check your connection."

// The view switch
export const SHOW = 'Show'
export const VIEW_WORDS: Record<View, string> = {
  due: 'Due this week',
  warm: 'Warm',
  company: 'By company',
  all: 'All',
  events: 'Events'
}

// No one yet
export const NO_ONE = 'No one here yet'
export const NO_ONE_BODY =
  "Most jobs are found through someone. Start with a few people you'd be glad to hear from: a former colleague, a manager, a friend from school."
export const OR = 'Or'
export const TELL_COACH = 'tell the Networking coach'
export const TELL_COACH_AFTER =
  'about someone, in your own words, and it offers to save them. Once saved, Claude here sees a contact only as a number. When you ask Claude in your own chat to use CareerOS, or schedule a coach, it can read your contacts but never their notes.'

// Words for the fixed lists
export const RELATIONSHIP_WORDS: Record<Relationship, string> = {
  recruiter: 'Recruiter',
  'hiring-manager': 'Hiring manager',
  referrer: 'Referrer',
  peer: 'Peer',
  'former-colleague': 'Former colleague',
  alumni: 'Alumni',
  manager: 'Manager',
  mentor: 'Mentor',
  other: 'Other'
}
export const WARMTH_WORDS: Record<Warmth, string> = {
  close: 'Close',
  'know-well': 'Know well',
  'met-once': 'Met once',
  'not-met': 'Not yet met'
}

// Dates. Days are kept as 'YYYY-MM-DD' and shown as that calendar day, whatever the time zone.
const asDate = (day: string) => new Date(`${day}T00:00:00Z`)
const say = (day: string, o: Intl.DateTimeFormatOptions) =>
  asDate(day).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })
/** "Oct 2", with the year when it isn't this year's. */
export const shortDay = (day: string, today: string) =>
  say(day, { month: 'short', day: 'numeric', ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) })
/** "Friday, October 2", with the year when it isn't this year's. */
export const longDay = (day: string, today: string) =>
  say(day, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {})
  })
export const TODAY = 'Today'
/** When a next step is due, in the Due this week table: "Today" or "Sat, Dec 5". */
export const byDay = (day: string, today: string) =>
  day === today ? TODAY : say(day, { weekday: 'short', month: 'short', day: 'numeric' })

// Rows
export const NONE = '—'
export const roleAt = (role: string | undefined, company: string) => (role ? `${role} at ${company}` : company)
export const companyRole = (company: string, role: string | undefined) => (role ? `${company} · ${role}` : company)
export const stepBy = (text: string, due: string | undefined, today: string) =>
  due ? `${text}, by ${shortDay(due, today)}` : text

// Due this week
export const NEXT_STEPS_SET = 'Next steps you set'
export const DUE_CAPTION = 'Next steps due this week'
export const NOTHING_DUE = "No next steps due by Sunday. Set one with Edit on a contact's page."
export const COL_CONTACT = 'Contact'
export const COL_NEXT_STEP = 'Next step'
export const COL_BY = 'By'
export const COL_ACTIONS = 'Actions'
export const LOG_IT = 'Log it'
/** Log it's name: its words, then who (the name holds what it shows). */
export const logItFor = (name: string) => `Log it for ${name}`

// Warm
export const WARM_CAPTION = 'Warm contacts'
export const warmCount = (n: number) =>
  `${n} ${n === 1 ? 'person' : 'people'} you're close to or know well, longest since you were in touch first.`
export const NO_WARM = "No one is marked close or know well yet. Set warmth with Edit on a contact's page."
export const COL_NAME = 'Name'
export const COL_RELATIONSHIP = 'Relationship'
export const COL_WARMTH = 'Warmth'
export const COL_LAST = 'Last contact'

// By company
export const PEOPLE = 'People'
export const SAVED_JOBS = 'Saved jobs'
export const noJobsAt = (company: string) => `No saved jobs at ${company}.`
export const ALONE_TITLE = "Saved jobs where you don't know anyone yet"
export const ALONE_HINT = 'Ask the people you know who has worked there, or ask for an informational interview.'

// All
export const SEARCH = 'Search contacts'
export const SEARCH_PLACEHOLDER = 'Name, company, role or tag'
export const SORT_BY = 'Sort by'
export const SORT_WORDS: Record<Sort, string> = {
  last: 'Last contact',
  name: 'Name',
  company: 'Company',
  next: 'Next step date'
}
export const allCount = (n: number) => `${n} ${n === 1 ? 'contact' : 'contacts'}`
export const matchCount = (shown: number, total: number, q: string) =>
  `${shown} of ${total} ${total === 1 ? 'contact matches' : 'contacts match'} “${q}”.`
export const ALL_CAPTION = 'Contacts'
export const matchCaption = (q: string) => `Contacts matching ${q}`
export const COL_COMPANY_ROLE = 'Company and role'
export const COL_TAGS = 'Tags'

// A contact's page
export const CONTACT_GONE = 'Contact not found'
export const CONTACT_GONE_BODY = "This contact was removed, or the link is to someone who isn't in your contacts."
export const DRAFT_A_NOTE = 'Draft a note'
export const draftNoteLabel = (name: string, role: string, company: string) =>
  `Draft a note to ${name} about the ${role} role at ${company}`
export const noJobForNote = (company: string, first: string) => `Add a job at ${company} to draft a note to ${first}.`
export const EDIT = 'Edit'
export const moreFor = (name: string) => `More for ${name}`
export const REMOVE_CONTACT = 'Remove from contacts'
export const contactRemoved = (name: string) => `Removed ${name} from your contacts`
export const UNDO = 'Undo'
export const aboutOf = (first: string) => `About ${first}`
export const HOW = 'How you know them'
export const LAST_CONTACT = 'Last contact'
export const NEXT_STEP = 'Next step'
export const TAGS = 'Tags'
export const NOT_SET = 'Not set'
export const stepByLong = (text: string, due: string | undefined, today: string) =>
  due ? `${text}, by ${longDay(due, today)}` : text
export const jobsAtTitle = (company: string) => `Saved jobs at ${company}`
/** What Claude is given about a contact (D8, #526): a number, relationship, warmth, dates and the saved jobs there. */
export const claudeSees = (first: string) =>
  `Here, Claude sees ${first} only as a contact number, with relationship, warmth, dates and which saved jobs they're at. Never their name, company, role, tags or notes. When you ask Claude in your own chat to use CareerOS, or schedule a coach, it can read all but the notes.`

// The contact form
export const editTitle = (name: string) => `Edit ${name}`
export const FORM_LINE =
  "Add only what they'd expect you to keep. Here, Claude never sees their name, role, tags or note. When you ask Claude in your own chat to use CareerOS, or schedule a coach, it can read all but the note."
export const NAME = 'Name'
export const COMPANY = 'Company'
export const ROLE = 'Role'
export const RELATIONSHIP = 'Relationship'
export const WARMTH = 'Warmth'
export const LAST_CONTACT_FIELD = 'Last contact (optional)'
export const NEXT_STEP_FIELD = 'Next step (optional)'
export const NEXT_STEP_PLACEHOLDER = 'Such as: ask about the SRE team'
export const BY = 'By'
export const LINKED_JOBS = 'Linked saved jobs'
export const LINK_NEEDS_COMPANY = 'Add a company to link the saved jobs there.'
export const noJobsToLink = (company: string) => `No saved jobs at ${company} yet.`
export const TAGS_FIELD = `Tags (up to ${NETWORK_LIMITS.tags})`
export const TAG_PLACEHOLDER = 'Type a tag and press Enter'
export const tagCount = (n: number) => `${n} / ${NETWORK_LIMITS.tags}`
export const removeTag = (t: string) => `Remove the tag ${t}`
export const NEEDS_NAME = 'A contact needs a name.'
export const needsCompany = (first: string) =>
  first ? `A contact needs a company. Add where ${first} works.` : 'A contact needs a company.'
export const NEEDS_STEP = 'Say what the next step is, or clear its date.'
export const ADD = 'Add contact'
export const SAVE = 'Save'
export const CANCEL = 'Cancel'

// Log an interaction (PRD v2.5 7.2, #525; docs/design/2.5/network.html state 6)
export const LOG_AN_INTERACTION = 'Log an interaction'
export const logWith = (name: string) => `Log an interaction with ${name}`
export const WHAT_HAPPENED = 'What happened'
export const KIND_WORDS = INTERACTION_WORDS
export const WHEN = 'When'
export const SHORT_NOTE = 'Short note (optional)'
export const LOG_NOTE_HINT = 'Kept with the log. Never sent to Claude.'
export const SAVE_TO_LOG = 'Save to the log'
export const setsLast = (first: string, day: string, today: string) =>
  `Saving sets ${first}'s last contact to ${monthDay(day, today)}.`
export const keepsLast = (first: string, day: string, today: string) =>
  `${first}'s last contact stays ${monthDay(day, today)}.`
export const NEEDS_KIND = 'Pick what happened.'
export const NEEDS_DATE = 'Pick the day it happened: today or earlier.'
export const NOTE_TOO_LONG = `Keep the note to ${NETWORK_LIMITS.interactionNote} characters.`
export const logged = (name: string, kind: InteractionKind, day: string, today: string) =>
  `Logged for ${name}: ${KIND_WORDS[kind]}, ${monthDay(day, today)}`
// The interactions log on a contact's page
export const INTERACTIONS = 'Interactions'
export const NOTHING_LOGGED = 'Nothing logged yet. Log an interaction after you message, call or meet them.'

// This week, the Networking coach's list (PRD v2.5 7.5, #526; docs/design/2.5/network.html states 1 and 9)
export const THIS_WEEK = 'This week'
export const NETWORKING_COACH = 'Networking coach'
export const WEEK_LEDE = 'A few steps worth taking, one at a time. Do any of them, or none.'
export const WEEK_LIST = "This week's steps"
export const RANKING = "Putting this week's steps in order…"
export const NOTHING_THIS_WEEK = 'Nothing else for this week. New steps come up as dates come round.'
export const WEEK_KIND_WORDS: Record<WeekKind, string> = {
  referral: 'Ask for a referral',
  reconnect: 'Reconnect',
  'follow-up': 'Follow up',
  thank: 'Thank',
  event: 'Go to an event'
}
export const askReferral = (name: string, company: string, role: string) =>
  `Ask ${name} at ${company} for an introduction, or a conversation about the ${role} role.`
export const reconnectWith = (name: string, company: string, last: string | undefined, today: string) =>
  `Reconnect with ${name} at ${company}. ${last ? `Last contact ${monthDay(last, today)}.` : 'No contact logged yet.'}`
export const followUpMessage = (name: string, company: string, day: string, today: string) =>
  `Follow up with ${name} at ${company}. You messaged on ${monthDay(day, today)} and haven't logged a reply.`
export const followUpAfter = (name: string, company: string, event: string, day: string, today: string) =>
  `Follow up with ${name} at ${company} after ${event} on ${monthDay(day, today)}.`
export const followUpStep = (name: string, company: string, step: string, day: string, today: string) =>
  `Follow up with ${name} at ${company}: “${step}” was due ${monthDay(day, today)}.`
export const thankFor = (name: string, what: 'intro' | 'referral', day: string, today: string) =>
  `Thank ${name} for the ${what === 'intro' ? 'introduction' : 'referral'} on ${monthDay(day, today)}.`
export const goTo = (event: string, day: string, company: string, today: string) =>
  `${event}, ${longDay(day, today)}. You saved a job at ${company}.`
export const DRAFT = 'Draft'
export const draftReferralTo = (name: string) => `Draft a referral ask to ${name}`
export const draftNoteTo = (name: string) => `Draft a note to ${name}`
export const OPEN_EVENT = 'Open the event'
export const DONE = 'Done'
export const doneLabel = (kind: WeekKind, name: string) =>
  ({
    referral: `Done: asked ${name} for a referral`,
    reconnect: `Done: reconnected with ${name}`,
    'follow-up': `Done: followed up with ${name}`,
    thank: `Done: thanked ${name}`,
    event: `Done: going to ${name}`
  })[kind]
export const goingTo = (event: string) => `Going to ${event}.`
export const undoOf = (what: string) => `Undo: ${what}`
export const WHAT_CLAUDE_SAW = 'What did Claude see?'
export const CLAUDE_SAW =
  "Each contact as a number, with relationship, warmth, dates and which saved jobs they're at. Never a name, company, role or note. CareerOS puts the names back on this screen."
export const BY_CLAUDE =
  'Picked by CareerOS from your contacts and jobs. Claude put them in order and worded them, then code checked it.'
export const BY_CODE = 'Written by CareerOS from your contacts and jobs.'
export const noClaude = (reason: string | undefined) =>
  `${reason ? `Claude isn't available because ${reasonWords(reason)}.` : "Claude couldn't put these in order just now."} These are in date order, in CareerOS's own words.`

// Events and communities (PRD v2.5 7.3, #527; docs/design/2.5/network-import.html states 1, 2 and 8)
export const EVENTS_LEDE = 'Meetups, conferences, online communities and alumni events.'
export const ADD_AN_EVENT = 'Add an event'
export const EVENTS_FULL = `You have ${MAX_EVENTS} events, the most CareerOS keeps. Remove one to add another.`
export const NO_EVENTS =
  "No events yet. Add a meetup, a conference or a community you're part of, and who to follow up with after it."
export const COMING_UP = 'Coming up'
export const COMMUNITIES = 'Communities'
export const PAST = 'Past'
export const COMING_CAPTION = 'Events coming up'
export const PAST_CAPTION = 'Past events'
export const COL_EVENT = 'Event'
export const COL_COMMUNITY = 'Community'
export const COL_WHEN = 'When'
export const COL_YOU = 'You'
export const COL_KIND = 'Kind'
export const FOLLOW_UP_WITH = 'Follow up with'
export const EVENT_KIND_WORDS: Record<EventKind, string> = {
  meetup: 'Meetup',
  conference: 'Conference',
  community: 'Online community',
  alumni: 'Alumni event',
  other: 'Other'
}
export const GOING_WORDS: Record<Going, string> = { maybe: 'Thinking about it', going: 'Going', went: 'Went' }
/** "6:30 pm". */
const clock = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}
/** When an event is: "Thu, Dec 10, 6:30 pm", or over several days "Nov 10 to 13" (with the year when not this year's). */
export const eventWhen = (e: NetworkEvent, today: string) => {
  if (!e.date) return NONE
  const year = e.date.slice(0, 4) !== today.slice(0, 4) ? ({ year: 'numeric' } as const) : {}
  if (e.until) {
    const sameMonth = e.until.slice(0, 7) === e.date.slice(0, 7)
    return `${say(e.date, { month: 'short', day: 'numeric' })} to ${say(e.until, sameMonth ? { day: 'numeric', ...year } : { month: 'short', day: 'numeric', ...year })}`
  }
  const day = say(e.date, { weekday: 'short', month: 'short', day: 'numeric', ...year })
  return e.time ? `${day}, ${clock(e.time)}` : day
}
/** The event's name opens it to edit; its name says so. */
export const editEvent = (name: string) => `Edit ${name}`
// The event form
export const EVENT_KIND = 'Kind'
export const DATE = 'Date'
export const DATE_OPTIONAL = 'Date (optional)'
export const TIME_FIELD = 'Time (optional)'
export const UNTIL_FIELD = 'Last day (optional)'
export const LINK_FIELD = 'Link (optional)'
export const HOST_FIELD = 'Host or place (optional)'
export const HOST_PLACEHOLDER = 'Such as: hosted by Datadog'
export const HOST_HINT = "Name the company that hosts it, and This week can tie it to the jobs you've saved."
export const YOU = 'You'
export const FOLLOW_UP_HINT = 'Only people in your contacts. Met someone new? Add them as a contact first.'
export const FOLLOW_UP_FULL = `Up to ${NETWORK_LIMITS.followUp} people for one event.`
export const YOUR_CONTACTS = 'Your contacts'
export const removePerson = (name: string) => `Remove ${name}`
export const noContactMatches = (typed: string) => `None of your contacts matches “${typed.trim()}”.`
export const EVENT_NEEDS_NAME = 'An event needs a name.'
export const EVENT_NEEDS_DATE = "Pick the day it's on. Only an online community can go without one."
export const LINK_HTTPS = 'A link needs to start with https://'
export const UNTIL_BEFORE = "The last day can't be before the first."
export const ADD_EVENT = 'Add event'
export const REMOVE_EVENT = 'Remove event'
export const eventRemoved = (name: string) => `Removed ${name} from your events`

// The LinkedIn connections import (PRD v2.5 7.4, #528; docs/design/2.5/network-import.html states 3 to 8)
export const IMPORT_LINKEDIN = 'Import from LinkedIn'
export const IMPORT_TITLE = 'Import LinkedIn connections'
export const IMPORT_LEDE =
  'Bring in the people you know from your own LinkedIn export, then pick the ones worth keeping.'
export const ON_DEVICE = 'Read on this device only.'
export const ON_DEVICE_MORE =
  "The file isn't uploaded anywhere, and nothing in it is sent to Claude. Nothing is saved until you pick people and press Import. Email addresses in the file are never kept."
export const ON_DEVICE_SHORT = 'Read on this device only. Nothing is saved until you press Import.'
export const GET_THE_FILE = 'Get the file from LinkedIn'
export const GET_STEPS = [
  'On LinkedIn, open Settings, then Data privacy, then Get a copy of your data.',
  'Pick Connections only, and request the archive. LinkedIn emails you a link, usually within a few minutes.',
  'Download it, open the folder, and find Connections.csv.'
]
export const CHOOSE_CSV = 'Choose Connections.csv'
export const OR_DROP = 'Or drop it here.'
export const CHOOSE_FILE = 'Choose the file'
export const CHOOSE_ANOTHER = 'Choose another file'
export const CONNECTIONS_FILE = 'Connections file'
export const readingFile = (file: string) => `Reading ${file} on this device…`
export const STOP = 'Stop'
export const readProblem = (problem: 'big' | 'columns' | 'empty' | 'unreadable', file: string) =>
  ({
    columns: `${file} isn't LinkedIn's connections file. CareerOS looks for the columns First Name, Last Name, Company and Position. In the LinkedIn download, it's the file named Connections.csv.`,
    empty: `${file} has no connections in it. Check it's the Connections.csv from your LinkedIn download.`,
    big: `${file} is bigger than a LinkedIn connections file can be. Choose the Connections.csv from your LinkedIn download.`,
    unreadable: `CareerOS couldn't read ${file}. Choose it again, or another copy of Connections.csv.`
  })[problem]
export const PICK_TITLE = 'Pick who to import'
const count = (n: number) => n.toLocaleString('en-US')
export const pickLede = (n: number, noCompany: number) =>
  `From Connections.csv: ${count(n)} ${n === 1 ? 'connection' : 'connections'}. Pick only the people you'd be glad to hear from.${noCompany ? ` ${count(noCompany)} without a company aren't listed: a contact needs one.` : ''}`
export const SEARCH_ROWS = 'Search'
export const SEARCH_ROWS_PLACEHOLDER = 'Name, company or position'
export const ONLY_SAVED = 'Only companies of my saved jobs'
const list = (names: string[], word = 'or') =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} ${word} ${names[names.length - 1]}`
export const savedCount = (shown: number, n: number, companies: string[]) =>
  companies.length
    ? `${count(shown)} of ${count(n)} work at ${list(companies)}.`
    : `None of the ${count(n)} work at a company of your saved jobs.`
export const ROWS_CAPTION = 'Connections in the file'
export const SAVED_CAPTION = 'Connections at companies of your saved jobs'
export const COL_PICK = 'Pick'
export const COL_POSITION = 'Position'
export const COL_CONNECTED = 'Connected'
export const ALREADY = 'Already a contact'
export const pickLabel = (name: string, company: string) => `Pick ${name}, ${company}`
export const hadLabel = (name: string, company: string) => `${name}, ${company}, already a contact`
export const showing = (shown: number, n: number) => `Showing ${count(shown)} of ${count(n)}.`
export const showMore = (n: number) => `Show ${count(n)} more`
export const IMPORT_REGION = 'Import'
export const picked = (n: number) => (n ? `${count(n)} picked` : 'None picked')
export const PICK_SOME = 'Pick people above to import them.'
export const SET_LATER = 'Set how you know each one afterwards, when you have a minute.'
export const IMPORT = 'Import'
export const importN = (n: number) => `Import ${count(n)} ${n === 1 ? 'person' : 'people'}`
export const overLimit = (have: number, n: number) => {
  const room = Math.max(0, MAX_CONTACTS - have)
  return `You have ${count(have)} contacts, and CareerOS keeps up to ${MAX_CONTACTS}, so ${count(room)} more fit. Unpick ${count(n - room)} to import.`
}
export const added = (n: number) => `Added ${count(n)} ${n === 1 ? 'person' : 'people'} to your network`
export const NONE_ADDED = 'No one was added'
export const notAdded = (names: string[]) =>
  `Not added: ${list(names, 'and')}, already ${names.length === 1 ? 'one of your contacts' : 'in your contacts'}.`
export const NEXT_SET =
  'Next, set the relationship and warmth for each. The Networking coach uses them to suggest who to ask, and when.'
export const NOT_KEPT = "Connections.csv was read on this device and isn't kept."
export const openName = (name: string) => `Open ${name}`
export const SEE_ALL = 'See all contacts'
