import { parseLinkedInUrl } from '../../ingest/linkedinUrl'
import { newId } from '../../model/ids'
import type { Source } from '../../model/types'
import type { Runtime } from '../../runtime/types'
import { readProfile, type ReadOptions } from './folio/read'
import type { FolioProfile } from './folio/types'
import { toSourceText } from './toSource'

export { ReadError as LinkedInReadError, SignInError, Stopped, SIGN_IN_MESSAGE } from './folio/read'
export { parseLinkedInUrl }

/** Reads the profile page and its experience, education, skills and certifications pages, one at a time. */
export async function readLinkedIn(
  rt: Runtime,
  url: string,
  opts: ReadOptions = {}
): Promise<{ profile: FolioProfile; warnings: string[] }> {
  const parsed = parseLinkedInUrl(url)
  if (!parsed) throw new Error('not-linkedin')
  return readProfile(rt, parsed.vanity, opts)
}

export function linkedInSource(profile: FolioProfile): Source {
  return {
    id: newId('src'),
    kind: 'linkedin',
    name: 'LinkedIn profile',
    url: profile.url,
    text: toSourceText(profile),
    addedAt: new Date().toISOString()
  }
}

/** Reads the person's own LinkedIn profile, read-only, and returns it as a source. */
export async function importLinkedIn(rt: Runtime, url: string, opts: ReadOptions = {}): Promise<Source> {
  return linkedInSource((await readLinkedIn(rt, url, opts)).profile)
}
