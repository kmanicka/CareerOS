import { BROWSER_UNAVAILABLE, SHOW_CHECKS as CHECKS_NAME, SUPPORT_LINES, SUPPORT_TITLE } from '../messages'
import { DOWNLOAD_PRE_UPDATE as PRE_UPDATE, ENGLISH_PHRASES, KIND_WORDS } from '../messages'
import { COACH_WORDS, DELETE_KEEPS, KEPT, NEVER_SENT, reasonWords } from '../messages'
import { CAPS } from '../../runtime/limits'

// Every user-facing string the settings screen shows.

export const PRIVACY =
  "Your data is kept in your own Claude account. When you ask CareerOS to read or write something, the text that task needs is sent to Claude, under Claude's own privacy terms."
/** The fixed "never sent" list (features/messages.ts), the same words as PRIVACY.md. */
export const NEVER_SENT_LEAD = 'These are never sent to Claude:'
export const NEVER_SENT_LIST = NEVER_SENT
export const RESTORE_WARNING = 'Restoring replaces everything here with the backup.'
export const KEEP_OPEN = 'Keep this window open until it finishes.'
export const DELETE_FAILED = 'Not everything was deleted. Check your connection and press Delete everything again.'
export const RESTORE_PARTIAL =
  "The restore stopped partway, so what's here is incomplete. Choose the same backup file and restore again."
export const RESTORE_UNDONE =
  "The restore didn't finish, so nothing here changed. Check your connection and restore again."
export const NEEDS_APP = BROWSER_UNAVAILABLE
export const INSTALL_ELSEWHERE = 'Installing as an app works in the Claude desktop app.'
export const REFUSED = {
  'not-careeros': "That file isn't a CareerOS backup.",
  'newer-schema': 'That backup is from a newer version of CareerOS. Update the app first.',
  'bad-json': "That file couldn't be read."
} as const

export const savedAs = (name: string) => `Saved ${name}`
export const BACKUP_NOT_SAVED = "The backup didn't save. Try again."
export const RESTORED = 'Restored.'
export const workProgress = (restoring: boolean, done: number, total: number) =>
  `${restoring ? 'Restoring…' : 'Deleting…'} ${done} of ${total}`

export const SETTINGS = 'Settings'
export const YOUR_DATA = 'Your data'
/** Shown in Your data once one kind of item reaches 80% of the most CareerOS keeps. */
export const NEAR_FULL_NOTE =
  "You're getting close to the most CareerOS can keep. Removing old items you no longer need leaves room for new ones."
const n = (x: number) => x.toLocaleString('en-US')
export const itemCount = (kind: keyof typeof CAPS, count: number) =>
  `${n(count)} of ${n(CAPS[kind])} ${KIND_WORDS[kind]}`
export const BACKUP_HINT = 'A backup is one file with everything you have added. Keep it somewhere safe.'
export const EXPORT_BACKUP = 'Export backup'
export const RESTORE_BACKUP = 'Restore backup'
export const DOWNLOAD_PRE_UPDATE = PRE_UPDATE
export const BACKUP_FILE = 'Backup file'
export const RESTORE = 'Restore'
export const CANCEL = 'Cancel'
export const DELETE_EVERYTHING = 'Delete everything'
export const DELETE_HINT =
  'This removes your resume facts, jobs, fit reads, resumes, answers, conversations, plans, drafts, contacts, career breaks and the backups kept in your account from here, and checks that nothing is left. Backups and resumes you downloaded are files on your device, which it does not touch: delete those yourself. Export a backup first if you might want them back.'
export const TYPE_DELETE = 'Type DELETE to confirm'
export const APP = 'App'
export const INSTALL = 'Install as an app'
export const INSTALLED = 'CareerOS is installed as an app.'
/** Pace, in the installed window only (#540, docs/design/2.5/inbox.html section 5). */
export const NOTIFY = 'Tell me when a briefing arrives'
export const NOTIFY_HINT = 'A desktop notification in the installed app. It never shows what the briefing says.'
export const NOTIFY_DENIED =
  'Notifications are turned off for CareerOS. You can allow them in its permissions in the Claude desktop app.'
export const version = (v: string) => `Version ${v}`
export const PRIVACY_HEADING = 'Privacy'
export const WHAT_IT_CAN_DO = 'What CareerOS can do'
export const SEE_SAMPLE = 'See a sample'

// Said to screen readers (see ui/Announcer.tsx): once when the work starts and once when it ends, not for every record.
export const RESTORE_STARTED = 'Restoring your backup. This can take a while.'
export const DELETE_STARTED = 'Deleting everything. This can take a while.'
export const DELETED = 'Everything is deleted.'

// ───────── 2.0: the page header and the new sections
export const LEDE = 'How CareerOS looks, your conversations, support, your data, and feedback for the maker.'
export const APPEARANCE = 'Appearance'
export const THEME = 'Theme'
export const THEMES = { system: 'System', light: 'Light', dark: 'Dark' } as const
export const THEME_HINT = 'System follows the light or dark setting of your device.'
export const SHOW_CHECKS = CHECKS_NAME
export const SHOW_CHECKS_HINT =
  'In a conversation, each sentence shows the facts it rests on. The same switch is in every conversation.'

export const CONVERSATIONS = 'Conversations'
export const conversationCount = (n: number) =>
  n === 0 ? 'You have no conversations.' : n === 1 ? 'You have 1 conversation.' : `You have ${n} conversations.`
// What a delete keeps (#311): the same list as the delete toasts, from features/messages.ts.
export const WHAT_A_DELETE_KEEPS = 'What a delete keeps'
export const CONVERSATIONS_KEEP =
  'Deleting a message, a conversation or all your conversations removes only the messages. These stay:'
export const DELETE_KEEPS_LIST = DELETE_KEEPS.map((k) => k[0].toUpperCase() + k.slice(1))
export const EVERYTHING_REMOVES = 'Delete everything, further down, removes all of them, your conversations too.'
export const DELETE_ALL_CONVERSATIONS = 'Delete all conversations'
export const deleteAllWarning = (n: number) =>
  `This deletes ${n === 1 ? 'your 1 conversation' : `all ${n} conversations`} and can't be undone. ${KEPT}`
export const deleteConversations = (n: number) => (n === 1 ? 'Delete 1 conversation' : `Delete ${n} conversations`)
export const conversationsDeleted = (n: number) =>
  `Deleted ${n === 1 ? '1 conversation' : `${n} conversations`}. ${KEPT}`
export const CONVERSATIONS_NOT_DELETED =
  'Not every conversation was deleted. Check your connection and press Delete all conversations again.'

export const SUPPORT = 'Support'
export const SUPPORT_LEAD = SUPPORT_TITLE
/** The support lines (PRD 9.6). */
export const supportResources = SUPPORT_LINES
export const SUPPORT_ENGLISH_ONLY = ENGLISH_PHRASES

export const ABOUT_COACHES = 'About the coaches'
export const COACHES_NOT_PEOPLE = `The coaches aren't people. Their ${COACH_WORDS}`

// Typing and listening (#215)
export const TYPING = 'Typing and listening'
export const SEND_WITH = 'Send a message with'
export const SEND_ENTER = 'Enter'
export const SEND_CTRL_ENTER = 'Ctrl+Enter'
export const SEND_WITH_HINT = 'With Ctrl+Enter (Cmd+Enter on a Mac), Enter starts a new line instead.'
export const HEAR = 'With a screen reader, hear a reply'
export const HEAR_COMPLETE = 'When it is complete'
export const HEAR_AS_IT_ARRIVES = 'As it arrives'
/** Which way the coach answers here (#334). */
export const COACH_REPLIES = 'Coach replies'
export const MODE_WORDS = {
  chat: 'Written by Claude, each sentence checked against your facts',
  guided: 'Set replies: Claude-written replies aren’t available here'
} as const
export const HEAR_HINT =
  'For replies Claude writes: hear each one once it is complete, or each checked sentence as it appears. Set replies are always heard whole.'
export const SHOW_SHORTCUTS = 'Show keyboard shortcuts'

// Diagnostics (#289): a log of Claude calls kept in the person's own account, with no words in it.
export const DIAGNOSTICS = 'Diagnostics'
export const DIAGNOSTICS_LEAD =
  "A log of CareerOS's calls to Claude, kept in your account: when, which task, how big, how long and how each ended. Nothing you or Claude wrote is in it."
const times = (x: number) => (x === 1 ? '1 time' : `${n(x)} times`)
export const callsThisWeek = (calls: number) =>
  calls === 0 ? 'No calls to Claude in the last 7 days.' : `CareerOS asked Claude ${times(calls)} in the last 7 days.`
export const CODE_WORDS = {
  schema: 'answer in the wrong shape',
  unavailable: 'Claude unavailable',
  declined: 'declined',
  'rate-limited': 'rate limited',
  'too-long': 'too long',
  failed: 'failed',
  cancelled: 'stopped',
  refused: 'a tool refused because the message held pasted text'
} as const
export const couldNotFinish = (count: number, code: keyof typeof CODE_WORDS, reason?: string) =>
  `${n(count)} couldn't finish: ${CODE_WORDS[code]}${reason ? ` (${reasonWords(reason)})` : ''}`
export const MOST_SENT = 'Sent the most this week'
const kb = (bytes: number) => `${(bytes / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} KB`
export const taskSent = (task: string, bytes: number) => `${task}: ${kb(bytes)}`
export const COPY_DIAGNOSTICS = 'Copy diagnostics'
/** The chat turns (#349): numbers only. */
export const CHAT_TURNS = 'Coach replies written by Claude'
export const turnLines = (s: {
  turns: number
  medianCalls: number
  maxCalls: number
  medianPromptBytes: number
  medianMs: number
}) => [
  `${n(s.turns)} replies: usually ${s.medianCalls === 1 ? '1 call' : `${s.medianCalls} calls`} to Claude each, ${s.maxCalls} at most`,
  `Usually ${kb(s.medianPromptBytes)} sent and ${(s.medianMs / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} seconds per reply`
]
export const COPY_TURN_SUMMARY = 'Copy the reply summary'
export const CLEAR_DIAGNOSTICS = 'Clear diagnostics'
export const DIAGNOSTICS_PREVIEW = 'This is exactly what will be copied.'
export const NO_TEXT_IN_IT = 'No text from your profile, jobs or conversations is in it.'
export const COPY = 'Copy'
export const DIAGNOSTICS_COPIED = 'Diagnostics copied.'
export const DIAGNOSTICS_NOT_COPIED = "That didn't copy. Select the text above and copy it yourself."
export const DIAGNOSTICS_CLEARED = 'Diagnostics cleared.'
export const DIAGNOSTICS_NOT_CLEARED = "The diagnostics weren't all cleared. Try again."
