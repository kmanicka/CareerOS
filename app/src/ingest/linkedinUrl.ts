/** The person's profile link, or null when this is not one. Only linkedin.com/in/<name> over https. */
export function parseLinkedInUrl(input: string): { vanity: string; url: string } | null {
  let u: URL
  try {
    u = new URL(input.trim())
  } catch {
    return null
  }
  if (u.protocol !== 'https:') return null
  if (u.hostname !== 'linkedin.com' && u.hostname !== 'www.linkedin.com') return null
  const m = /^\/in\/([^/]+)/.exec(u.pathname)
  if (!m) return null
  let vanity: string
  try {
    vanity = decodeURIComponent(m[1])
  } catch {
    return null
  }
  return { vanity, url: `https://www.linkedin.com/in/${encodeURIComponent(vanity)}/` }
}
