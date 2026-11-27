import { useEffect, useState, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import {
  Banner,
  Button,
  Check,
  Drawer,
  Empty,
  Entry,
  EntryList,
  Field,
  IconButton,
  Menu,
  MenuItem,
  MenuLabel,
  MenuRule,
  Redline,
  Select,
  Stepper,
  Switch,
  Tag,
  TextArea,
  useToast
} from './index'
import './Gallery.css'

type Theme = 'light' | 'dark'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="gallery-section">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

const TOKENS = [
  'paper',
  'sheet',
  'sunk',
  'ink',
  'graphite',
  'faint',
  'rule',
  'rule-strong',
  'pine',
  'pine-hover',
  'pine-wash',
  'marker',
  'marker-ink',
  'marker-bar',
  'redline',
  'redline-wash'
]

export function Gallery() {
  const [theme, setTheme] = useState<Theme>(() =>
    matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  )
  const [drawer, setDrawer] = useState(false)
  const [text, setText] = useState('Platform engineer')
  const [about, setAbout] = useState('I build the systems other engineers rely on.')
  const [pick, setPick] = useState('Remote')
  const [check, setCheck] = useState(true)
  const [sw, setSw] = useState(false)
  const [step, setStep] = useState(1)
  const toast = useToast()

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  return (
    <>
      <header className="topbar">
        <h1>CareerOS design system</h1>
        <span className="spacer" />
        <div className="gallery-row" style={{ margin: 0 }} role="group" aria-label="Theme">
          <Button
            variant={theme === 'light' ? 'primary' : undefined}
            onClick={() => setTheme('light')}
            aria-pressed={theme === 'light'}
          >
            Light
          </Button>
          <Button
            variant={theme === 'dark' ? 'primary' : undefined}
            onClick={() => setTheme('dark')}
            aria-pressed={theme === 'dark'}
          >
            Dark
          </Button>
        </div>
      </header>
      <main className="page">
        <Section title="Colour tokens">
          <div className="gallery-row">
            {TOKENS.map((t) => (
              <div key={t} style={{ width: 96 }}>
                <div
                  style={{
                    height: 36,
                    borderRadius: 6,
                    background: `var(--${t})`,
                    border: '1px solid var(--rule-strong)'
                  }}
                />
                <div className="gallery-note">{t}</div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Type">
          <div
            className="type-serif"
            style={{ fontSize: 34, lineHeight: 1.1, fontWeight: 450, letterSpacing: '-0.012em' }}
          >
            Newsreader for titles and prose
          </div>
          <p className="type-serif" style={{ fontSize: 16.5, lineHeight: 1.55, margin: '10px 0' }}>
            Led the migration of the billing system and cut month-end close from six days to two.
          </p>
          <p style={{ margin: 0 }}>
            Schibsted Grotesk for the interface. <span style={{ color: 'var(--graphite)' }}>Secondary text.</span>{' '}
            <span style={{ color: 'var(--faint)' }}>Tertiary text.</span>
          </p>
        </Section>

        <Section title="Button">
          <div className="gallery-row">
            <Button>Default</Button>
            <Button variant="primary">Primary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button variant="ghost" className="danger">
              <Trash2 size={14} aria-hidden /> With icon
            </Button>
          </div>
          <div className="gallery-row">
            <Button size="lg" variant="primary">
              Large primary
            </Button>
            <Button size="lg">Large</Button>
            <Button disabled>Disabled</Button>
            <Button variant="primary" disabled>
              Disabled primary
            </Button>
            <IconButton aria-label="Delete">
              <Trash2 size={16} aria-hidden />
            </IconButton>
          </div>
        </Section>

        <Section title="Fields">
          <div className="grid">
            <Field label="Role" value={text} onChange={setText} hint="Plain text field" />
            <Field label="Role, edited" value={text} onChange={setText} modified onRevert={() => setText('Engineer')} />
            <Field label="Headline" value="" onChange={() => {}} placeholder="Empty with placeholder" max={120} />
            <Select label="Where" value={pick} onChange={setPick} options={['Remote', 'Hybrid', 'On site']} />
            <div className="span2">
              <TextArea label="About" prose value={about} onChange={setAbout} max={300} />
            </div>
            <Check label="Open to relocation" checked={check} onChange={setCheck} />
            <Switch
              title="Pause before each save"
              desc="Check each change before it is kept."
              checked={sw}
              onChange={setSw}
            />
          </div>
        </Section>

        <Section title="Entry list">
          <EntryList>
            <Entry
              title="Senior platform engineer"
              meta={
                <>
                  <span>Northwind</span>
                  <span className="dim">2021 to now</span>
                </>
              }
              marked
              tags={<Tag>Edited</Tag>}
            >
              <Field label="Title" value="Senior platform engineer" onChange={() => {}} />
            </Entry>
            <Entry
              title="Backend engineer"
              meta={
                <>
                  <span>Contoso</span>
                  <span className="dim">2018 to 2021</span>
                </>
              }
              tags={<Tag tone="new">New</Tag>}
              marked
            />
            <Entry title="Support engineer" meta="Fabrikam, 2016 to 2018" tags={<Tag tone="del">Removed</Tag>} />
            <Entry title="" meta="Untitled entry" />
          </EntryList>
        </Section>

        <Section title="Tag">
          <div className="gallery-row">
            <Tag>Edited</Tag>
            <Tag tone="new">New</Tag>
            <Tag tone="del">Removed</Tag>
          </div>
        </Section>

        <Section title="Redline">
          <Redline
            before="Led a team of four engineers on the billing system."
            after="Led the team of four engineers on the billing platform and its reports."
          />
          <p className="gallery-note" style={{ marginTop: 14 }}>
            Added only
          </p>
          <Redline before="" after="Built the first version of the search service." />
          <p className="gallery-note" style={{ marginTop: 14 }}>
            Removed only
          </p>
          <Redline before="Responsible for various duties." after="" />
        </Section>

        <Section title="Drawer">
          <Button onClick={() => setDrawer(true)}>Open drawer</Button>
          {drawer && (
            <Drawer
              title="Review changes"
              onClose={() => setDrawer(false)}
              footer={
                <div className="row">
                  <span className="muted" style={{ fontSize: 13 }}>
                    2 of 2 selected
                  </span>
                  <span className="spacer" />
                  <Button variant="primary" onClick={() => setDrawer(false)}>
                    Keep changes
                  </Button>
                </div>
              }
            >
              <div className="group-title">Experience</div>
              <Redline before="Led a team of four." after="Led the team of four on billing." />
            </Drawer>
          )}
        </Section>

        <Section title="Menu">
          <div className="gallery-row">
            <Menu label="Actions">
              <MenuLabel>Entry</MenuLabel>
              <MenuItem onSelect={() => toast.show('Renamed')}>Rename</MenuItem>
              <MenuItem onSelect={() => toast.show('Duplicated')}>Duplicate</MenuItem>
              <MenuRule />
              <MenuItem danger onSelect={() => toast.show('Removed')}>
                Remove
              </MenuItem>
            </Menu>
          </div>
        </Section>

        <Section title="Toast">
          <Button onClick={() => toast.show('Saved to your library')}>Show a toast</Button>
        </Section>

        <Section title="Empty">
          <Empty title="No roles yet" action={<Button variant="primary">Add a role</Button>}>
            Add a role you are considering and its requirements show up here.
          </Empty>
        </Section>

        <Section title="Banner">
          <div className="stack" style={{ gap: 10 }}>
            <Banner>Your data stays in this artifact until you export a backup.</Banner>
            <Banner tone="error">That file could not be read. Check that it is a CareerOS backup.</Banner>
          </div>
        </Section>

        <Section title="Stepper">
          <div className="stack">
            <Stepper steps={['Sources', 'Facts', 'Direction', 'Target']} current={step} />
            <div className="gallery-row">
              <Button onClick={() => setStep((s) => Math.max(0, s - 1))}>Back</Button>
              <Button onClick={() => setStep((s) => Math.min(4, s + 1))}>Next</Button>
            </div>
          </div>
        </Section>
      </main>
    </>
  )
}
