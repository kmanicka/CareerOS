import './Switch.css'
export function Switch({
  title,
  desc,
  checked,
  onChange
}: {
  title: string
  desc?: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="t">{title}</span>
        {desc && <span className="d">{desc}</span>}
      </span>
    </label>
  )
}
