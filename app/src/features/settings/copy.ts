import { BROWSER_UNAVAILABLE } from '../messages'

// Every user-facing string the settings screen shows.

export const PRIVACY =
  "Your data is kept in your own Claude account. What you add is sent to Claude to be read, under Claude's own privacy terms."
export const RESTORE_WARNING = 'Restoring replaces everything here with the backup.'
export const KEEP_OPEN = 'Keep this window open until it finishes.'
export const DELETE_FAILED = 'Not everything was deleted. Check your connection and press Delete everything again.'
export const RESTORE_PARTIAL =
  "The restore stopped partway, so what's here is incomplete. Choose the same backup file and restore again."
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
export const BACKUP_HINT = 'A backup is one file with everything you have added. Keep it somewhere safe.'
export const EXPORT_BACKUP = 'Export backup'
export const RESTORE_BACKUP = 'Restore backup'
export const BACKUP_FILE = 'Backup file'
export const RESTORE = 'Restore'
export const CANCEL = 'Cancel'
export const DELETE_EVERYTHING = 'Delete everything'
export const DELETE_HINT =
  'This removes your resume facts, jobs, fit reads, resumes and answers from here, and checks that nothing is left. Backups and resumes you downloaded are files on your device, which it does not touch: delete those yourself. Export a backup first if you might want them back.'
export const TYPE_DELETE = 'Type DELETE to confirm'
export const APP = 'App'
export const INSTALL = 'Install as an app'
export const INSTALLED = 'CareerOS is installed as an app.'
export const version = (v: string) => `Version ${v}`
export const PRIVACY_HEADING = 'Privacy'
