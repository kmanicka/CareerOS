import './Switch.css'
export function Switch({
  title,
  desc,
  checked,
  onChange,
  onWord = 'On',
  offWord = 'Off',
  titleHidden = false
}: {
  title: string
  /** The title is for screen readers only, when the name is already written beside the switch (a list row). */
  titleHidden?: boolean
  desc?: string
  checked: boolean
  onChange: (v: boolean) => void
  /** The state in words beside the switch, so it never rests on the knob's position or colour alone (#219). */
  onWord?: string
  offWord?: string
}) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className={titleHidden ? 't sr-only' : 't'}>{title}</span>
        {desc && <span className="d">{desc}</span>}
      </span>
      <span className="switch-word" aria-hidden>
        {checked ? onWord : offWord}
      </span>
    </label>
  )
}
