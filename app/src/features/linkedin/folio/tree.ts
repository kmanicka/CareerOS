// Adapted from Folio (same author), read path only.
/**
 * Reading the output of the Claude app browser's `read_page` (an
 * accessibility tree, one node per line, two-space-free indentation by
 * depth) and `get_page_text` (the page's visible text).
 *
 *   link [ref_72] href="https://www.linkedin.com/company/1481/"
 *    generic "Northwind Labs" [ref_73]
 *   combobox "On-site" [ref_26]
 *    option "On-site" (selected) value="LocationType_ON_SITE"
 *
 * Names are cut at about 100 characters, so long text (descriptions,
 * About) is taken from the page text, using the cut name as an anchor.
 */

export interface TreeNode {
  i: number
  depth: number
  role: string
  name: string
  ref?: string
  href?: string
  placeholder?: string
  value?: string
  selected: boolean
  /** Index of the nearest enclosing link, or -1. */
  inLink: number
  /** Index one past this node's subtree. */
  end: number
}

const NAME_END = /"(?= \[ref_\d+\]| \((?:selected|checked|disabled|expanded|collapsed|pressed)[^)]*\)| [a-z-]+="|$)/g

export function parseTree(text: string): TreeNode[] {
  const nodes: TreeNode[] = []
  for (const raw of text.split('\n')) {
    if (/^(Tab Context:|Viewport:)/.test(raw)) break
    if (!raw.trim() || /^\[output truncated/.test(raw.trim())) continue
    const m = raw.match(/^( *)([A-Za-z][\w-]*)(.*)$/)
    if (!m) continue
    let rest = m[3]
    let name = ''
    if (rest.startsWith(' "')) {
      NAME_END.lastIndex = 2
      const e = NAME_END.exec(rest)
      const end = e ? e.index : rest.lastIndexOf('"')
      name = rest.slice(2, end > 1 ? end : rest.length).replace(/\\"/g, '"')
      rest = rest.slice(end + 1)
    }
    const attr = (k: string) => rest.match(new RegExp(` ${k}="([^"]*)"`))?.[1]
    nodes.push({
      i: nodes.length,
      depth: m[1].length,
      role: m[2],
      name: name.trim(),
      ref: rest.match(/\[(ref_\d+)\]/)?.[1],
      href: attr('href'),
      placeholder: attr('placeholder'),
      value: attr('value'),
      selected: /\(selected\)/.test(rest),
      inLink: -1,
      end: 0
    })
  }
  // Subtree ends and enclosing links.
  const stack: TreeNode[] = []
  for (const n of nodes) {
    while (stack.length && stack[stack.length - 1].depth >= n.depth) stack.pop()!.end = n.i
    for (let k = stack.length - 1; k >= 0; k--) {
      if (stack[k].role === 'link') {
        n.inLink = stack[k].i
        break
      }
    }
    stack.push(n)
  }
  while (stack.length) stack.pop()!.end = nodes.length
  return nodes
}

export function subtree(nodes: TreeNode[], n: TreeNode): TreeNode[] {
  return nodes.slice(n.i + 1, n.end)
}

/** Nodes inside the first node matching `pred` (or all nodes when none). */
export function within(nodes: TreeNode[], pred: (n: TreeNode) => boolean): TreeNode[] {
  const root = nodes.find(pred)
  return root ? subtree(nodes, root) : nodes
}

/** The body of `get_page_text` output, without its Title/URL header. */
export function pageBody(text: string): string {
  const i = text.indexOf('\n---\n')
  let body = i >= 0 ? text.slice(i + 5) : text
  const t = body.indexOf('\n\nTab Context:')
  if (t >= 0) body = body.slice(0, t)
  return body.replace(/\[truncated to \d+ chars\]\s*$/, '')
}

export function pageUrl(text: string): string {
  return text.match(/^URL: (\S+)/m)?.[1] || ''
}

/**
 * Whitespace-insensitive search in page text, so a tree name (spaces
 * collapsed, cut short) can be found in the text (with line breaks).
 */
export class TextIndex {
  private norm = ''
  private map: number[] = []
  constructor(public readonly text: string) {
    let space = false
    for (let i = 0; i < text.length; i++) {
      const c = text[i]
      if (/\s/.test(c)) {
        if (!space && this.norm) {
          this.norm += ' '
          this.map.push(i)
        }
        space = true
      } else {
        this.norm += c
        this.map.push(i)
        space = false
      }
    }
    this.map.push(text.length)
  }
  /** Position in the original text where `needle` starts, at or after `from`. */
  find(needle: string, from = 0): number {
    const n = needle.replace(/\s+/g, ' ').trim()
    if (!n) return -1
    let startNorm = 0
    while (startNorm < this.map.length - 1 && this.map[startNorm] < from) startNorm++
    const k = this.norm.indexOf(n, startNorm)
    return k < 0 ? -1 : this.map[k]
  }
}
