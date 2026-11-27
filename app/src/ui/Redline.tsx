import { wordDiff } from './wordDiff'
import './Redline.css'

export function Redline({ before, after, clamp }: { before: string; after: string; clamp?: boolean }) {
  if (!before && !after)
    return (
      <div className="redline">
        <span className="empty-val">Empty</span>
      </div>
    )
  return (
    <div className={`redline ${clamp ? 'clamp' : ''}`.trim()}>
      {wordDiff(before, after).map((p, i) =>
        p.op === 'ins' ? (
          <ins key={i}>{p.text}</ins>
        ) : p.op === 'del' ? (
          <del key={i}>{p.text}</del>
        ) : (
          <span key={i}>{p.text}</span>
        )
      )}
    </div>
  )
}
