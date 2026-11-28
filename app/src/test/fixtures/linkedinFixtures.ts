// Test helper: synthetic LinkedIn pages for the fictional Jordan Rivera, in the formats the
// Claude app's browser returns (read_page tree, get_page_text). No captured data.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { localRuntime, type LocalRuntime } from '../../runtime/local'

const dir = join(__dirname, '../../../fixtures/linkedin')
const read = (name: string) => readFileSync(join(dir, name), 'utf8')

export const PROFILE_URL = 'https://www.linkedin.com/in/jordan-rivera-demo/'
export const pages = {
  profile: read('profile.txt'),
  /** The same profile as another member sees it: no owner controls. */
  stranger: read('stranger.txt'),
  signin: read('signin.txt'),
  experience: { tree: read('experience.tree.txt'), text: read('experience.txt') },
  education: { tree: read('education.tree.txt'), text: read('education.txt') },
  skills: { tree: read('skills.tree.txt') },
  certifications: { tree: read('certifications.tree.txt') }
}

/** A local runtime that serves Jordan's profile, and logs every page read in order. */
export function linkedInRuntime(
  over: { pages?: Record<string, string>; trees?: Record<string, string> } = {}
): LocalRuntime & { reads: string[] } {
  const d = (s: string) => `${PROFILE_URL}details/${s}/`
  const rt = localRuntime({
    pages: {
      [PROFILE_URL]: pages.profile,
      [d('experience')]: pages.experience.text,
      [d('education')]: pages.education.text,
      ...over.pages
    },
    trees: {
      [d('experience')]: pages.experience.tree,
      [d('education')]: pages.education.tree,
      [d('skills')]: pages.skills.tree,
      [d('certifications')]: pages.certifications.tree,
      ...over.trees
    }
  })
  const reads: string[] = []
  const { readPage, readTree } = rt.browser
  rt.browser.readPage = async (u) => (reads.push(`text ${u}`), readPage(u))
  rt.browser.readTree = async (u) => (reads.push(`tree ${u}`), readTree(u))
  return Object.assign(rt, { reads })
}
