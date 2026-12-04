// The privacy lines on screen say what PRIVACY.md says, no less and no more (#440).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BREAK_NOTE_HINT, LIMITS_HINT, UPLOAD_WARNING } from './chat/copy'
import { LIMITS_FIELD_HINT } from './fit/copy'
import { BREAK_REASON_HINT } from './profile/copy'
import { DELETE_HINT } from './settings/copy'

const privacy = readFileSync(join(__dirname, '../../../PRIVACY.md'), 'utf8')

describe('privacy lines match PRIVACY.md (#440)', () => {
  it('the upload warning names date of birth, photo, nationality and health', () => {
    for (const w of ['date of birth', 'photo', 'nationality', 'health']) expect(UPLOAD_WARNING).toContain(w)
  })

  it('a break note is not called private to "only you": it is in backups, as PRIVACY.md says', () => {
    expect(privacy).toMatch(/career breaks with their reasons/)
    for (const h of [BREAK_NOTE_HINT, BREAK_REASON_HINT]) {
      expect(h).not.toMatch(/only you/i)
      expect(h).toMatch(/backup/)
      expect(h).toMatch(/isn’t sent to Claude/)
    }
  })

  it('"won’t accept" says it goes to Claude, as the assessFit row says', () => {
    expect(privacy).toMatch(/what you want next and won't accept/)
    for (const h of [LIMITS_HINT, LIMITS_FIELD_HINT]) expect(h).toMatch(/sent to Claude with each fit read/)
  })

  it('Delete everything names the backups kept in the account, as PRIVACY.md does', () => {
    expect(privacy).toMatch(/Delete everything:[^\n]*the backups kept in your account/)
    expect(DELETE_HINT).toMatch(/the backups kept in your account/)
  })
})
