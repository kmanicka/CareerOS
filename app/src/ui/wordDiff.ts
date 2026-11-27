export type DiffPart = { op: 'same' | 'del' | 'ins'; text: string }

/** Word-level diff (longest common subsequence), used for the redline view. */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = before.split(/(\s+)/).filter((x) => x !== '')
  const b = after.split(/(\s+)/).filter((x) => x !== '')
  if (a.length * b.length > 400_000) {
    return [
      ...(before ? [{ op: 'del' as const, text: before }] : []),
      ...(after ? [{ op: 'ins' as const, text: after }] : [])
    ]
  }
  const n = a.length
  const m = b.length
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const out: DiffPart[] = []
  const push = (text: string, op: DiffPart['op']) => {
    const last = out[out.length - 1]
    if (last && last.op === op) last.text += text
    else out.push({ op, text })
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push(a[i], 'same')
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) push(a[i++], 'del')
    else push(b[j++], 'ins')
  }
  while (i < n) push(a[i++], 'del')
  while (j < m) push(b[j++], 'ins')
  return out
}
