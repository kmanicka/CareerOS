// Several links read as jobs (PRD 10 batchRead): which links one message holds, at most MAX_LINKS. The reading itself
// is the readJobs workflow, which runs them one by one outside the conversation.

const LINK = /^(?:https?:\/\/|www\.)[^\s<>"]+$/i

/** True when the text is one link and nothing else. */
export const isLink = (text: string): boolean => LINK.test(text.trim())

/** Every link anywhere in text, such as the person's own words around them. */
export const linksAmong = (text: string): string[] => text.split(/\s+/).filter((p) => LINK.test(p))

/** The most links read as jobs from one message. */
const MAX_LINKS = 10

/** A LinkedIn profile: read only through the profile import, which checks it is the person's own, never in a batch. */
const isLinkedInProfile = (url: string) => /(?:^|\/\/|\.)linkedin\.com\/in\//i.test(url)

/**
 * The links in text that is several links and nothing else (one per line or space apart), or [] when it isn't.
 * LinkedIn profile links are left out: a batch reads jobs.
 */
export function linksIn(text: string): string[] {
  const parts = text.trim().split(/\s+/).filter(Boolean)
  return parts.length > 1 && parts.every((p) => LINK.test(p))
    ? [...new Set(parts)].filter((p) => !isLinkedInProfile(p))
    : []
}

/** The jobs one batch reads from pasted text: its links, at most MAX_LINKS, in the order given. */
export const batchRead = ({ text }: { text: string }): { jobs: { url: string }[] } => ({
  jobs: linksIn(text)
    .slice(0, MAX_LINKS)
    .map((url) => ({ url }))
})
