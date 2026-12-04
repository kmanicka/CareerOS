import { useEffect, useState, type ReactNode } from 'react'
import {
  Briefcase,
  CalendarDays,
  Copy,
  ExternalLink,
  MoreHorizontal,
  Plus,
  Settings,
  Trash2,
  UserRound
} from 'lucide-react'
import {
  Actions,
  AppShell,
  Aside,
  Avatar,
  Banner,
  Bubble,
  Button,
  Canvas,
  Card,
  Check,
  CheckedLine,
  Checklist,
  CoachMessage,
  CoachPicker,
  Composer,
  ConfirmFirst,
  Divider,
  Drawer,
  Empty,
  Entry,
  EntryList,
  FactChip,
  FactNumber,
  FactStatus,
  Field,
  Fill,
  FileMessage,
  IconButton,
  LeftOutLine,
  Letter,
  Menu,
  MenuItem,
  MenuLabel,
  MenuRule,
  NextStep,
  Note,
  Outcome,
  PageHeader,
  PastedBlock,
  QuickReplies,
  RailItem,
  RailSection,
  Redline,
  Row,
  Rows,
  RuleList,
  Segmented,
  Select,
  Sentence,
  Spellings,
  StatusLine,
  Stepper,
  Suggestions,
  Switch,
  Tag,
  TextArea,
  UserMessage,
  Verdict,
  useToast,
  type CoachOption,
  type FactState
} from './index'
import './Gallery.css'

/*
 * The component library page (development only, #/gallery). Every component with every state, in both themes,
 * with "Show checks" to see the sentence gutter. The sample person is Jordan Rivera, as in the 2.0 prototype.
 */

/** Design 15 (#203): the teacher and veteran examples (PRD B.2). */
const BRIDGES: { title: string; fact: string; words: string; suggest: [string, string][] }[] = [
  {
    title: 'In your words, for curriculum design',
    fact: 'Designed unit plans for 140 students',
    words: 'Designed learning units with measurable outcomes for 140 learners',
    suggest: [
      ['unit plans', 'learning units'],
      ['students', 'learners']
    ]
  },
  {
    title: 'In your words, for team leadership',
    fact: 'Platoon sergeant for 32 soldiers, accountable for the property book',
    words: 'Team lead for 32 staff, accountable for asset management',
    suggest: [
      ['platoon sergeant', 'team lead'],
      ['soldiers', 'staff'],
      ['property book', 'asset management']
    ]
  }
]
const ROLE_EXAMPLES: { who: string; roles: [string, string[]][] }[] = [
  {
    who: 'A teacher aiming for instructional design',
    roles: [
      ['Instructional designer', ['Unit plans for 140 students', 'Year 10 curriculum']],
      ['Corporate trainer', ['English teacher']]
    ]
  },
  {
    who: 'A logistics NCO leaving the army',
    roles: [
      ['Operations manager', ['Platoon sergeant']],
      ['Supply chain analyst', ['Property book']],
      ['Logistics coordinator', ['Convoy planning']]
    ]
  }
]

type Theme = 'light' | 'dark'

function Section({ id, title, lede, children }: { id: string; title: string; lede?: string; children: ReactNode }) {
  return (
    <section className="gallery-section" aria-labelledby={`g-${id}`}>
      <h2 id={`g-${id}`} className="type-display">
        {title}
      </h2>
      {lede && <p className="gallery-lede">{lede}</p>}
      {children}
    </section>
  )
}

function Demo({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`gallery-demo${wide ? ' wide' : ''}`}>
      <h3>{title}</h3>
      {children}
    </div>
  )
}

const COLOURS: { group: string; tokens: string[] }[] = [
  { group: 'Surfaces', tokens: ['bg', 'surface', 'sunk'] },
  { group: 'Text', tokens: ['text', 'text-2', 'text-3'] },
  { group: 'Lines and controls', tokens: ['rule', 'rule-strong', 'control'] },
  { group: 'Accent', tokens: ['accent', 'accent-hover', 'accent-wash', 'on-accent'] },
  { group: 'Career coach', tokens: ['coach-career', 'coach-career-hover', 'coach-career-wash', 'on-coach-career'] },
  { group: 'Skill coach', tokens: ['coach-skill', 'coach-skill-hover', 'coach-skill-wash', 'on-coach-skill'] },
  { group: 'Needs you', tokens: ['attention-wash', 'attention-ink', 'attention-bar'] },
  { group: 'Failed or removed', tokens: ['problem', 'problem-wash'] }
]
const TYPE: { name: string; size: string; display?: boolean; mono?: boolean }[] = [
  { name: 'Page title · 30', size: 'var(--text-3xl)', display: true },
  { name: 'Card title · 20', size: 'var(--text-xl)', display: true },
  { name: 'Conversation title · 17', size: 'var(--text-lg)', display: true },
  { name: 'Body · 16', size: 'var(--text-md)' },
  { name: 'Chips, hints, labels · 14', size: 'var(--text-sm)' },
  { name: 'The floor · 13', size: 'var(--text-xs)' },
  { name: 'F1 F4 · mono 12', size: 'var(--text-xs)', mono: true }
]
const SPACE = [1, 2, 3, 4, 5, 6, 7, 8]
const RADII = ['r-sm', 'r-md', 'r-lg', 'r-xl', 'r-pill']
const SHADOWS = ['shadow-1', 'shadow-2', 'shadow-3']

interface Fact {
  short: string
  text: string
  quote: string
  source: string
  state: FactState
}
const FACTS: Record<string, Fact> = {
  f1: {
    short: 'Northwind · Kafka migration',
    text: 'Led the migration of order events from RabbitMQ to Kafka',
    quote: 'Led migration of the order-event pipeline from RabbitMQ to Kafka across 14 services',
    source: 'jordan-rivera-resume.pdf, page 1',
    state: 'unconfirmed'
  },
  f2: {
    short: 'Northwind · senior engineer',
    text: 'Senior Software Engineer at Northwind Logistics, 2019 to 2024',
    quote: 'Senior Software Engineer, Northwind Logistics. Sep 2019 to Oct 2024',
    source: 'jordan-rivera-resume.pdf, page 1',
    state: 'confirmed'
  },
  f3: {
    short: 'Northwind · containers',
    text: 'Ran services on containers with Docker and Amazon ECS',
    quote: 'Containerised and ran 20+ services on Docker and Amazon ECS',
    source: 'jordan-rivera-resume.pdf, page 1',
    state: 'confirmed'
  },
  f4: {
    short: 'Northwind · p99 latency',
    text: 'Cut p99 latency on the dispatch API by 40%',
    quote: 'Cut dispatch API p99 latency by 40% by moving hot reads to Redis',
    source: 'jordan-rivera-resume.pdf, page 1',
    state: 'confirmed'
  },
  f5: {
    short: 'Northwind · mentoring',
    text: 'Mentored three engineers',
    quote: 'Mentored 3 junior engineers through promotion',
    source: 'jordan-rivera-resume.pdf, page 1',
    state: 'rejected'
  },
  f7: {
    short: 'Work authorisation',
    text: 'Can work in the US without sponsorship',
    quote: 'Yes, I can work in the US without sponsorship.',
    source: 'Your answer on 26 November',
    state: 'confirmed'
  }
}
const STATE_WORD: Record<FactState, string> = {
  confirmed: 'Confirmed',
  unconfirmed: 'needs your OK',
  rejected: 'rejected'
}

const COACHES: CoachOption[] = [
  { id: 'career', name: 'Career coach', initial: 'C', note: 'Jobs, networking, resume, the first week' },
  { id: 'skill', name: 'Skill coach', initial: 'S', note: 'Skills, gaps across jobs, learning plans' },
  { id: 'interview', name: 'Interview coach', initial: 'I', note: 'Coming in 2.1', disabled: true }
]

export function Gallery() {
  const [theme, setTheme] = useState<Theme>(() =>
    matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  )
  const [checks, setChecks] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [text, setText] = useState('Platform engineer')
  const [about, setAbout] = useState('I build the systems other engineers rely on.')
  const [pick, setPick] = useState('Remote')
  const [check, setCheck] = useState(true)
  const [sw, setSw] = useState(false)
  const [step, setStep] = useState(1)
  const [filter, setFilter] = useState<'all' | 'un' | 'ok'>('all')
  const [fact, setFact] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [coach, setCoach] = useState('career')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [shellPage, setShellPage] = useState('acme')
  const [shellCanvas, setShellCanvas] = useState(false)
  const [spellings, setSpellings] = useState(['TCS'])
  const toast = useToast()

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const chip = (id: string) => {
    const f = FACTS[id]
    return (
      <FactChip
        key={id}
        state={f.state}
        label={f.short}
        word={f.state === 'confirmed' ? undefined : STATE_WORD[f.state]}
        name={`Fact: ${f.text}. ${STATE_WORD[f.state]}. Open it in Details.`}
        onOpen={() => setFact(id)}
      />
    )
  }
  const num = (id: string, n: number) => {
    const f = FACTS[id]
    return (
      <FactNumber
        n={n}
        state={f.state}
        name={`Fact: ${n}, ${f.text}. ${STATE_WORD[f.state]}. Open it in Details.`}
        onOpen={() => setFact(id)}
      />
    )
  }
  const shown = fact ? FACTS[fact] : null

  return (
    <div className="gallery" data-checks={checks ? 'on' : 'off'}>
      <header className="topbar">
        <h1>CareerOS design system</h1>
        <span className="spacer" />
        <Switch title="Show checks" checked={checks} onChange={setChecks} />
        <div className="gallery-row" role="group" aria-label="Theme">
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
      <div className="gallery-page">
        <nav className="gallery-toc" aria-label="Sections">
          {[
            ['foundations', 'Foundations'],
            ['actions', 'Actions'],
            ['forms', 'Forms'],
            ['conversation', 'Conversation'],
            ['cards', 'Cards'],
            ['layout', 'Layout and navigation'],
            ['records', 'Records and notices']
          ].map(([id, label]) => (
            <a
              key={id}
              href={`#g-${id}`}
              onClick={(e) => {
                e.preventDefault()
                document.getElementById(`g-${id}`)?.scrollIntoView()
              }}
            >
              {label}
            </a>
          ))}
        </nav>

        <Section
          id="foundations"
          title="Foundations"
          lede="Tokens from tokens.css. Every colour has a light and a dark value."
        >
          <Demo title="Colour" wide>
            <div className="gallery-swatch-groups">
              {COLOURS.map((g) => (
                <div key={g.group} className="gallery-swatch-group">
                  <h4>{g.group}</h4>
                  <div className="gallery-swatches">
                    {g.tokens.map((t) => (
                      <div key={t} className="gallery-swatch">
                        <span className="gallery-swatch-chip" style={{ background: `var(--${t})` }} />
                        <code>--{t}</code>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Demo>
          <Demo title="Type">
            <div className="gallery-type">
              {TYPE.map((t) => (
                <div
                  key={t.name}
                  className={t.display ? 'type-display' : t.mono ? 'gallery-mono' : undefined}
                  style={{ fontSize: t.size, lineHeight: t.display ? 'var(--leading-tight)' : 'var(--leading)' }}
                >
                  {t.name}
                </div>
              ))}
            </div>
          </Demo>
          <Demo title="Space">
            <div className="gallery-space">
              {SPACE.map((n) => (
                <div key={n} className="gallery-space-row">
                  <code>--space-{n}</code>
                  <span style={{ width: `var(--space-${n})` }} />
                </div>
              ))}
            </div>
          </Demo>
          <Demo title="Shape">
            <div className="gallery-shapes">
              {RADII.map((r) => (
                <div key={r} className="gallery-shape">
                  <span style={{ borderRadius: `var(--${r})` }} />
                  <code>--{r}</code>
                </div>
              ))}
            </div>
          </Demo>
          <Demo title="Elevation">
            <div className="gallery-shapes">
              {SHADOWS.map((s) => (
                <div key={s} className="gallery-shape">
                  <span className="raised" style={{ boxShadow: `var(--${s})` }} />
                  <code>--{s}</code>
                </div>
              ))}
            </div>
          </Demo>
        </Section>

        <Section id="actions" title="Actions">
          <Demo title="Button">
            <div className="gallery-row">
              <Button>Default</Button>
              <Button variant="primary">Primary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="ghost" className="danger">
                <Trash2 size={16} aria-hidden /> With icon
              </Button>
            </div>
            <div className="gallery-row">
              <Button size="lg" variant="primary">
                Large primary
              </Button>
              <Button size="lg">Large</Button>
              <Button size="sm">Small</Button>
              <Button disabled>Disabled</Button>
              <Button variant="primary" disabled>
                Disabled primary
              </Button>
            </div>
            <div className="gallery-row" data-coach="skill">
              <Button variant="primary">Primary in the Skill coach</Button>
              <Button size="sm" variant="primary">
                Small
              </Button>
            </div>
          </Demo>
          <Demo title="IconButton">
            <div className="gallery-row">
              <IconButton aria-label="Delete">
                <Trash2 size={20} aria-hidden />
              </IconButton>
              <IconButton aria-label="Copy">
                <Copy size={20} aria-hidden />
              </IconButton>
              <IconButton aria-label="Open" disabled>
                <ExternalLink size={20} aria-hidden />
              </IconButton>
            </div>
          </Demo>
          <Demo title="Tag">
            <div className="gallery-row">
              <Tag>Nice to have</Tag>
              <Tag tone="outline">Must-have</Tag>
              <Tag tone="marker">Edited</Tag>
              <Tag tone="new">New</Tag>
              <Tag tone="del">Removed</Tag>
              <Tag tone="coach">Learnable in weeks</Tag>
              <span data-coach="skill">
                <Tag tone="coach">Related work</Tag>
              </span>
            </div>
          </Demo>
          <Demo title="Menu">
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
              <Menu label={<MoreHorizontal size={18} aria-hidden />} name="Conversation options" place="down right">
                <MenuItem onSelect={() => toast.show('Renamed')}>Rename</MenuItem>
                <MenuItem danger onSelect={() => toast.show('Deleted')}>
                  Delete conversation
                </MenuItem>
              </Menu>
            </div>
          </Demo>
        </Section>

        <Section id="forms" title="Forms">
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
          <Demo title="Segmented">
            <Segmented
              label="Show"
              value={filter}
              onChange={setFilter}
              options={[
                { id: 'all', label: 'All' },
                { id: 'un', label: 'Needs your OK (2)' },
                { id: 'ok', label: 'Confirmed' }
              ]}
            />
          </Demo>
        </Section>

        <Section
          id="conversation"
          title="Conversation"
          lede="Turn on Show checks in the bar to see each sentence's gutter."
        >
          <div className="gallery-conv">
            <Note>Today</Note>
            <CoachMessage
              name="Career coach"
              initial="C"
              onInfo={() => toast.show('About the Career coach')}
              infoLabel="About the Career coach"
            >
              <Bubble>
                <p>
                  <Sentence gutter="general" general>
                    Hi, I’m the Career coach. I help with the whole search: what to aim for, which jobs are worth your
                    time, and how to get in.
                  </Sentence>
                  <Sentence gutter="general" general>
                    Before anything else, how are things right now?
                  </Sentence>
                </p>
              </Bubble>
              <QuickReplies
                label="Replies"
                onPick={() => {}}
                options={[
                  { id: 'laid-off', label: 'Just laid off', primary: true },
                  { id: 'while', label: 'Been searching a while' },
                  { id: 'fields', label: 'Changing fields' },
                  { id: 'skip', label: 'Not now' }
                ]}
              />
            </CoachMessage>
            <UserMessage>Just laid off</UserMessage>
            <FileMessage name="jordan-rivera-resume.pdf" size="212 KB" />
            <PastedBlock label="Pasted link · read only if you choose" mono>
              https://acme.example/jobs/4821
            </PastedBlock>
            <StatusLine onStop={() => toast.show('Stopped')} stopLabel="Stop">
              Looking at your deal-breakers, then reading 4 requirements against your facts…
            </StatusLine>
            <CoachMessage name="Career coach" initial="C">
              <Bubble>
                <p>
                  <Sentence gutter={num('f1', 1)} facts={chip('f1')}>
                    Their main ask is platform migrations, and you led the migration of order events to Kafka at
                    Northwind.
                  </Sentence>
                  <Sentence gutter={num('f4', 2)} facts={chip('f4')}>
                    You also cut p99 latency on the dispatch API by 40%, which speaks to the reliability work in the
                    posting.
                  </Sentence>
                  <Sentence gutter={num('f5', 3)} facts={chip('f5')}>
                    You mentored engineers, which you set aside as not yours to claim.
                  </Sentence>
                </p>
                <LeftOutLine summary="Part of this was left out. See why.">
                  <p>
                    The rule that failed: <strong>numbers</strong>. It used a number none of your facts contain. A
                    left-out sentence is never shown.
                  </p>
                </LeftOutLine>
                <CheckedLine onOpen={() => toast.show('Opens the four facts')}>
                  Checked against 4 of your facts, 1 needs your OK
                </CheckedLine>
              </Bubble>
              <QuickReplies
                label="Replies"
                picked="learn"
                onPick={() => {}}
                options={[
                  { id: 'nobody', label: 'I don’t know anyone at Acme' },
                  { id: 'learn', label: 'What should I learn first?' }
                ]}
              />
            </CoachMessage>
            <Divider coach="skill">Skill coach joined. It sees this conversation.</Divider>
            <div data-coach="skill">
              <StatusLine>Reading your 6 saved jobs…</StatusLine>
            </div>
            <CoachMessage
              coach="skill"
              name="Skill coach"
              initial="S"
              onInfo={() => toast.show('About the Skill coach')}
              infoLabel="About the Skill coach"
            >
              <Bubble>
                <p>
                  <Sentence gutter={num('f3', 1)} facts={chip('f3')}>
                    You’ve run services on containers at Northwind, so start by describing that in your own words.
                  </Sentence>
                  <Sentence gutter="general" general>
                    Then a short hands-on project can cover the rest.
                  </Sentence>
                </p>
                <CheckedLine onOpen={() => toast.show('Opens the fact')}>Checked against 1 of your facts</CheckedLine>
              </Bubble>
              <QuickReplies
                label="Replies"
                onPick={() => {}}
                options={[
                  { id: 'words', label: 'Describe it in my own words', primary: true },
                  { id: 'plan', label: 'Make a learning plan' }
                ]}
              />
            </CoachMessage>
          </div>
          <Demo title="Avatar">
            <div className="gallery-row">
              <Avatar initial="C" size="sm" />
              <Avatar initial="C" />
              <Avatar initial="C" size="lg" />
              <Avatar initial="S" coach="skill" size="sm" />
              <Avatar initial="S" coach="skill" />
              <Avatar initial="S" coach="skill" size="lg" label="Skill coach" />
            </div>
          </Demo>
          <Demo title="Fact chip">
            <div className="gallery-row">
              {chip('f2')}
              {chip('f1')}
              {chip('f5')}
              <span data-coach="skill">{chip('f3')}</span>
            </div>
          </Demo>
          <Demo title="Fact status">
            <div className="gallery-row">
              <FactStatus state="confirmed">Confirmed</FactStatus>
              <FactStatus state="unconfirmed">Needs your OK</FactStatus>
              <span data-coach="skill">
                <FactStatus state="confirmed">All confirmed</FactStatus>
              </span>
            </div>
          </Demo>
          <Demo title="Status line">
            <div className="gallery-stack">
              <StatusLine>Reading the Acme posting…</StatusLine>
              <StatusLine onStop={() => toast.show('Stopped')} stopLabel="Stop">
                Reading your resume…
              </StatusLine>
            </div>
          </Demo>
          <Demo title="Composer and coach picker" wide>
            <div className="gallery-composer" data-coach={coach}>
              <Suggestions
                label="Suggestions"
                onPick={(id) =>
                  setMessage(id === 'paste' ? 'https://acme.example/jobs/4821' : 'What should I learn first?')
                }
                items={[
                  { id: 'paste', label: 'Paste the Acme job link' },
                  { id: 'learn', label: 'What should I learn first?' }
                ]}
              />
              <Composer
                label="Message"
                placeholder="Ask about a job, a skill or your next step"
                value={message}
                onChange={setMessage}
                onSend={(t) => {
                  toast.show(`Sent: ${t}`)
                  setMessage('')
                  setBusy(true)
                }}
                busy={busy}
                onStop={() => setBusy(false)}
                sendLabel="Send"
                stopLabel="Stop"
                onAttach={() => toast.show('Attach a file')}
                attachLabel="Attach a file"
                onMention={() => setPickerOpen(true)}
                hint="Enter to send · Shift+Enter for a new line · @ for a coach"
                picker={
                  <CoachPicker
                    label="Send to"
                    coaches={COACHES}
                    value={coach}
                    onChange={setCoach}
                    open={pickerOpen}
                    onOpenChange={setPickerOpen}
                  />
                }
              />
              <p className="gallery-note">
                Send a message to see the busy state, where Send becomes Stop. Type @ first to open the picker.
              </p>
            </div>
          </Demo>
        </Section>

        <Section id="cards" title="Cards">
          <div className="gallery-cards">
            <Card
              kind={
                <>
                  <Briefcase size={14} aria-hidden /> Job
                </>
              }
              title="Acme · Staff Platform Engineer"
              actions={
                <>
                  <Button>
                    <ExternalLink size={16} aria-hidden />
                    Open
                  </Button>
                  <Button>Remove</Button>
                </>
              }
            >
              <p className="gallery-meta">Austin, TX · hybrid, 3 days in the office · $185,000 to $215,000</p>
              <Rows label="Requirements">
                <Row label="Platform migration experience" trailing={<Tag tone="outline">Must-have</Tag>} />
                <Row label="Kubernetes in production" trailing={<Tag tone="outline">Must-have</Tag>} />
                <Row label="8+ years in backend or platform work" trailing={<Tag tone="outline">Must-have</Tag>} />
                <Row label="People management" trailing={<Tag>Nice to have</Tag>} />
              </Rows>
            </Card>

            <Card
              kind="Fit read"
              title="Acme · Staff Platform Engineer"
              actions={
                <>
                  <Button>Tailor a resume</Button>
                  <Button>Ask the Skill coach about a gap</Button>
                </>
              }
            >
              <h4>Deal-breakers, first</h4>
              <Rows label="Deal-breakers">
                <Row label={<>Work authorisation {chip('f7')}</>} trailing={<Outcome met>Met</Outcome>} />
                <Row label="Austin, hybrid 3 days" trailing={<Outcome met>Met</Outcome>}>
                  You said yes
                </Row>
                <Row label="Pay $185k to $215k" trailing={<Outcome met>Met</Outcome>}>
                  Above your floor of $170k
                </Row>
              </Rows>
              <Verdict tone="positive">Apply with a referral</Verdict>
              <p>
                <Sentence gutter="F1" facts={chip('f1')}>
                  You match their main ask, platform migrations, but miss one must-have: Kubernetes in production.
                </Sentence>
              </p>
              <h4>Gaps</h4>
              <Rows label="Gaps">
                <Row
                  label="Kubernetes in production"
                  trailing={
                    <>
                      <Tag tone="outline">Must-have</Tag>
                      <span data-coach="skill">
                        <Tag tone="coach">Related work</Tag>
                      </span>
                    </>
                  }
                />
                <Row label="People management" trailing={<Tag>Usually learned in a role</Tag>} />
              </Rows>
              <NextStep lead="Next step:" actions={<Button variant="primary">Draft a “who do you know?” note</Button>}>
                ask your network who they know at Acme. A referral counts for more here than a cold application.
              </NextStep>
            </Card>

            <Card kind="Questions for this job" title="What Globex asks first">
              <div className="gallery-question" role="group" aria-label="Will you need them to sponsor you?">
                <strong>Will you need them to sponsor you?</strong>
                <span className="gallery-note">
                  Doesn’t sponsor: “We are unable to sponsor work visas for this role.”
                </span>
                <div className="gallery-row">
                  <Button variant="primary">Yes</Button>
                  <Button>No</Button>
                </div>
              </div>
              <div className="gallery-question" role="group" aria-label="Globex lists this: London, hybrid 2 days">
                <strong>Globex lists this: London, hybrid 2 days</strong>
                <span>Can you work there, on those terms?</span>
                <div className="gallery-row">
                  <Button variant="primary">Yes</Button>
                  <Button>Yes, with adjustments</Button>
                  <Button>No</Button>
                </div>
              </div>
              <p className="gallery-note">
                Asked together, once. Yes, with adjustments, counts as yes for this job only; nobody asks what they are.
              </p>
            </Card>

            <Card kind="Fit read" title="Globex · Data Engineer">
              <h4>Deal-breakers, first</h4>
              <Rows label="Deal-breakers">
                <Row label="Work authorisation" trailing={<Outcome met={false}>Not met</Outcome>}>
                  Authorized to work in the US
                </Row>
              </Rows>
              <h4>Sponsorship</h4>
              <Rows label="Sponsorship">
                <Row label="Doesn’t sponsor">
                  “We are unable to sponsor work visas for this role.” You said you’ll need sponsorship.
                </Row>
              </Rows>
              <h4>May not be needed for the job</h4>
              <Rows label="May not be needed for the job">
                <Row label="Native English speaker" />
              </Rows>
              <p className="gallery-note">Postings often ask for these without needing them. They aren’t gaps.</p>
              <Verdict tone="neutral">Skip this one</Verdict>
              <p>This employer says it won’t sponsor. That isn’t about you.</p>
              <NextStep lead="Next step:" actions={<Button>I still care about Globex</Button>}>
                put this time into a better-fit job.
              </NextStep>
            </Card>

            <Card kind="Fit read" title="Acme · Staff Platform Engineer" actions={<Button>Change my answer</Button>}>
              <h4>Deal-breakers, first</h4>
              <Rows label="Deal-breakers">
                <Row label={<>Work authorisation {chip('f7')}</>} trailing={<Outcome met>Met</Outcome>} />
                <Row label="Austin, hybrid 3 days" trailing={<Outcome met={false}>Not met</Outcome>}>
                  You said no
                </Row>
              </Rows>
              <Verdict tone="neutral">Skip this one</Verdict>
              <Aside>
                A skip means this posting asks for things your facts don’t show yet. It isn’t a verdict on you.
              </Aside>
              <NextStep lead="Next step:">
                look at the next job on your list. Your answer about Austin is saved.
              </NextStep>
            </Card>

            <Card
              coach="skill"
              kind="Gaps across jobs · 6 saved jobs"
              title="Three gaps, most-asked first"
              actions={
                <>
                  <Button variant="primary">Describe it in my own words</Button>
                  <Button>Make a learning plan</Button>
                </>
              }
            >
              <Rows label="Gaps">
                <Row label={<b>Kubernetes in production</b>} trailing={<Tag tone="coach">Related work</Tag>}>
                  Must-have in 4 of 6 jobs
                </Row>
                <Row label={<b>Terraform</b>} trailing={<Tag tone="new">Learnable in weeks</Tag>}>
                  Must-have in 2 of 6 jobs
                </Row>
                <Row label={<b>People management</b>} trailing={<Tag>Usually learned in a role</Tag>}>
                  Nice to have in 2 of 6 jobs
                </Row>
              </Rows>
              <NextStep lead="Start here:">describe the container work at Northwind in platform words.</NextStep>
            </Card>

            <Card kind="First-week plan" title="This week, gently" actions={<Button>Open in Today</Button>}>
              <Checklist
                label="This week"
                items={[
                  { id: 'w1', label: 'Tell two or three people you trust what happened.' },
                  {
                    id: 'w2',
                    label: 'Look at one job you’re curious about.',
                    action: (
                      <Button size="sm" variant="primary">
                        Look at a job
                      </Button>
                    )
                  },
                  { id: 'w3', label: 'Write down your last day and the dates your pay and benefits end.' },
                  { id: 'w4', label: <>Note three pieces of work at Northwind you’re proud of. {chip('f2')}</> }
                ]}
              />
            </Card>

            <Card coach="skill" kind="Learning plan" title="Three weeks toward Kubernetes in production">
              <Checklist
                label="Plan"
                items={[
                  {
                    id: 'p1',
                    label: (
                      <>
                        <b>Week 1.</b> Move one service onto a local Kubernetes cluster, and write down what changed.
                      </>
                    ),
                    meanwhile: (
                      <>
                        <b>Meanwhile:</b> send the “who do you know at Acme?” note to three people.
                      </>
                    ),
                    action: 'Acme +3'
                  },
                  {
                    id: 'p2',
                    checked: true,
                    label: (
                      <>
                        <b>Week 2.</b> Add health checks, a rolling deploy and a rollback.
                      </>
                    ),
                    meanwhile: (
                      <>
                        <b>Meanwhile:</b> apply to Globex.
                      </>
                    ),
                    action: '2 jobs'
                  }
                ]}
              />
            </Card>

            <Card
              kind="Draft message · referral ask"
              title="To Priya Shah at Acme"
              actions={
                <>
                  <Button variant="primary" disabled>
                    <Copy size={16} aria-hidden />
                    Copy
                  </Button>
                  <Button aria-pressed={editing} onClick={() => setEditing((e) => !e)}>
                    {editing ? 'Done' : 'Edit'}
                  </Button>
                  <span className="gallery-meta">Copy turns on once the sentence is settled.</span>
                </>
              }
            >
              <Letter editable={editing} label="Referral ask to Priya Shah">
                <p>Hi Priya,</p>
                <p>
                  Thanks for offering to help. I’m applying for the Staff Platform Engineer role at Acme:
                  acme.example/jobs/4821. Would you be willing to refer me for it?
                </p>
                <ConfirmFirst
                  title="Confirm this first"
                  actions={
                    <>
                      <Button size="sm">Confirm the fact</Button>
                      <Button size="sm">Leave it out</Button>
                    </>
                  }
                >
                  A sentence here rests on “Led the migration of order events from RabbitMQ to Kafka”, which you haven’t
                  confirmed.
                </ConfirmFirst>
                <p>
                  Thanks,
                  <br />
                  Jordan
                </p>
              </Letter>
              <RuleList
                label="Checks on this draft"
                items={[
                  { state: 'ok', text: '64 of 100 words' },
                  { state: 'ok', text: 'Has the job link' },
                  { state: 'ok', text: 'One clear ask, and an easy way to say no' },
                  { state: 'waiting', text: 'Confirmed facts only: 1 sentence waits on you' }
                ]}
              />
            </Card>

            <Card kind="Draft message · “who do you know?”" title="A note to a few people you know">
              <Letter>
                <p>
                  Hi <Fill>first name</Fill>,
                </p>
                <p>
                  I’m looking at a Staff Platform Engineer role at Acme in Austin. Do you know anyone who works there?
                </p>
              </Letter>
              <Actions>
                <Button variant="primary">
                  <Copy size={16} aria-hidden />
                  Copy
                </Button>
                <Button>Edit</Button>
              </Actions>
            </Card>
          </div>
          <h3 className="gallery-sub">Changing fields: Bridge wording and Roles that fit</h3>
          <div className="gallery-cards">
            {BRIDGES.map((b) => (
              <Card
                key={b.title}
                kind="Your words"
                title={b.title}
                actions={
                  <>
                    <Button variant="primary">Save as my words</Button>
                    <Button variant="ghost">Dismiss</Button>
                  </>
                }
              >
                <div className="gallery-bridge">
                  <div className="gallery-bridge-side">
                    <strong>Your fact</strong>
                    <div className="gallery-bridge-orig">{b.fact}</div>
                  </div>
                  <div className="gallery-bridge-side">
                    <TextArea label="In your words" minRows={2} value={b.words} onChange={() => {}} />
                    <strong>Words the new field often uses</strong>
                    <div className="gallery-row">
                      {b.suggest.map(([from, to]) => (
                        <span key={to} className="gallery-suggestion">
                          <Tag tone="outline">Suggestion</Tag> “{to}” for “{from}”
                        </span>
                      ))}
                    </div>
                    <p className="gallery-note">
                      Suggestions from a fixed word list, not facts. They change the words, never what you did.
                    </p>
                  </div>
                </div>
              </Card>
            ))}
            {ROLE_EXAMPLES.map((r) => (
              <Card
                key={r.who}
                kind="Roles that fit"
                title="Roles your facts point to"
                reassure="Code matched these from a fixed word list. They are suggestions, not a judgment of you."
                actions={<Button variant="ghost">Dismiss</Button>}
              >
                <p className="gallery-note">{r.who}</p>
                <Rows label="Roles">
                  {r.roles.map(([title, facts]) => (
                    <Row
                      key={title}
                      label={<span className="type-display">{title}</span>}
                      trailing={
                        <>
                          <Button variant="primary">Aim for this</Button>
                          <Button variant="ghost">Edit</Button>
                        </>
                      }
                    >
                      From{' '}
                      {facts.map((f) => (
                        <FactChip
                          key={f}
                          state="confirmed"
                          label={f}
                          name={`Fact: ${f}. Open it in Details.`}
                          onOpen={() => {}}
                        />
                      ))}
                    </Row>
                  ))}
                </Rows>
              </Card>
            ))}
          </div>
        </Section>

        <Section id="layout" title="Layout and navigation">
          <Demo title="Page header" wide>
            <PageHeader
              titleAs="h2"
              title="Your facts"
              lede="7 facts · 5 confirmed · 2 need your OK. Coaches can only say what these show."
              actions={<Button>Add a fact</Button>}
            />
          </Demo>
          <Demo title="App shell, rail and canvas" wide>
            <p className="gallery-note">
              The frame follows its own width: a canvas column at 1200px and up, an overlay from 768px, and a rail
              drawer behind the menu button below that.
            </p>
            <div className="gallery-frame">
              <AppShell
                mainAs="div"
                railLabel="Conversations and pages"
                menuLabel="Open conversations"
                header={
                  <div className="gallery-shell-head">
                    <span className="type-display">Acme · Staff Platform Engineer</span>
                    <span className="gallery-meta">Career coach · Skill coach</span>
                  </div>
                }
                rail={
                  <>
                    <div className="gallery-brand type-display">CareerOS</div>
                    <Button>
                      <Plus size={16} aria-hidden />
                      New conversation
                    </Button>
                    <RailSection title="Topics">
                      <RailItem
                        icon={<Avatar initial="C" size="sm" />}
                        title="Getting started"
                        sub="Career coach"
                        current={shellPage === 'start'}
                        onClick={() => setShellPage('start')}
                        menu={
                          <Menu
                            label={<MoreHorizontal size={18} aria-hidden />}
                            name="Options for Getting started"
                            place="down right"
                          >
                            <MenuItem danger onSelect={() => toast.show('Deleted')}>
                              Delete conversation
                            </MenuItem>
                          </Menu>
                        }
                      />
                    </RailSection>
                    <RailSection title="Jobs">
                      <RailItem
                        icon={<Avatar initial="C" size="sm" />}
                        title="Acme · Staff Platform Engineer"
                        sub="Career coach · Skill coach"
                        current={shellPage === 'acme'}
                        onClick={() => setShellPage('acme')}
                      />
                      <RailItem
                        icon={<Avatar initial="C" size="sm" />}
                        title="Globex · Senior Backend Engineer"
                        sub="Fit read: Apply"
                        current={shellPage === 'globex'}
                        onClick={() => setShellPage('globex')}
                      />
                    </RailSection>
                    <RailSection>
                      <RailItem
                        icon={<UserRound size={18} aria-hidden />}
                        title="Profile"
                        onClick={() => setShellPage('profile')}
                        current={shellPage === 'profile'}
                      />
                      <RailItem
                        icon={<Briefcase size={18} aria-hidden />}
                        title="Jobs"
                        trailing="6"
                        onClick={() => setShellPage('jobs')}
                        current={shellPage === 'jobs'}
                      />
                      <RailItem
                        icon={<CalendarDays size={18} aria-hidden />}
                        title="Today"
                        onClick={() => setShellPage('today')}
                        current={shellPage === 'today'}
                      />
                      <RailItem
                        icon={<Settings size={18} aria-hidden />}
                        title="Settings"
                        onClick={() => setShellPage('settings')}
                        current={shellPage === 'settings'}
                      />
                    </RailSection>
                  </>
                }
                canvas={
                  shellCanvas ? (
                    <Canvas title="Fit read" closeLabel="Close Details" onClose={() => setShellCanvas(false)}>
                      <p>The full fit read opens here, beside the conversation.</p>
                      <Verdict tone="positive">Apply with a referral</Verdict>
                    </Canvas>
                  ) : undefined
                }
              >
                <div className="gallery-shell-body">
                  <CoachMessage name="Career coach" initial="C">
                    <Bubble>
                      <p>
                        <Sentence gutter="general" general>
                          The fit read is ready. Open it beside the conversation.
                        </Sentence>
                      </p>
                    </Bubble>
                    <Actions>
                      <Button onClick={() => setShellCanvas(true)}>
                        <ExternalLink size={16} aria-hidden />
                        Open the fit read
                      </Button>
                    </Actions>
                  </CoachMessage>
                </div>
              </AppShell>
            </div>
          </Demo>
        </Section>

        <Section id="records" title="Records and notices" lede="From 1.x, on the new tokens.">
          <Demo title="Entry list" wide>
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
                tags={<Tag tone="marker">Edited</Tag>}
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
          </Demo>
          <Demo title="Credentials" wide>
            <p className="gallery-note">
              Always the person's exact words. The status is theirs to set; until then it says so, so "in progress" is
              never read as held.
            </p>
            <EntryList>
              <Entry
                title="RN"
                meta={
                  <>
                    <span>Texas Board of Nursing</span>
                    <span>Texas</span>
                    <span>Also written as Registered Nurse</span>
                  </>
                }
                tags={
                  <>
                    <Tag tone="new">Active</Tag>
                    <FactStatus state="confirmed">Confirmed</FactStatus>
                  </>
                }
              />
              <Entry
                title="Informatics nursing certification"
                meta="American Nurses Credentialing Center"
                tags={
                  <>
                    <Tag>In progress</Tag>
                    <FactStatus state="confirmed">Confirmed</FactStatus>
                  </>
                }
              />
              <Entry
                title="Secret clearance"
                meta="US Department of Defense, 2019"
                tags={
                  <>
                    <Tag tone="del">Lapsed</Tag>
                    <FactStatus state="confirmed">Confirmed</FactStatus>
                  </>
                }
              />
              <Entry
                title="Degree recognition, BTech"
                meta="Ontario, WES"
                marked
                tags={
                  <>
                    <Tag tone="outline">Status not set</Tag>
                    <FactStatus state="unconfirmed">Needs your OK</FactStatus>
                  </>
                }
              />
            </EntryList>
          </Demo>
          <Demo title="Career break" wide>
            <Card title="Career breaks" titleAs="h4" actions={<Button>Add a career break</Button>}>
              <p className="gallery-note">
                Dates and a label. A note you add stays here: it never goes into a resume, a draft or what Claude reads
                unless you put it there yourself.
              </p>
              <Rows label="Career breaks">
                <Row
                  label="Caring for someone"
                  trailing={
                    <>
                      <Button size="sm">Edit</Button>
                      <Button size="sm" variant="ghost">
                        Remove
                      </Button>
                    </>
                  }
                >
                  2019-04 to 2025-01 · Private note: Looked after my mother.
                </Row>
                <Row
                  label="Personal reasons"
                  trailing={
                    <>
                      <Button size="sm">Edit</Button>
                      <Button size="sm" variant="ghost">
                        Remove
                      </Button>
                    </>
                  }
                >
                  2016-02 to 2016-11
                </Row>
              </Rows>
              <div className="gallery-row">
                <Field label="From" value="2019-04" onChange={() => {}} />
                <Field label="To (or present)" value="2025-01" onChange={() => {}} />
                <Select
                  label="Label"
                  value="Caring for someone"
                  options={['Personal reasons', 'Caring for someone', 'Health', 'Study', 'Relocation', 'Other']}
                  onChange={() => {}}
                />
              </div>
            </Card>
          </Demo>
          <Demo title="Things a reader may ask about" wide>
            <Card
              kind="Things a reader may ask about"
              title="2 things in your dates a reader may ask about"
              reassure="Many people have dates like these. You decide what, if anything, to say about them."
            >
              <p className="gallery-note">Shown only when you ask, or when you tailor a resume.</p>
              <Rows label="Things a reader may ask about">
                <Row
                  label="A break of 5 years 9 months, after Finance Manager at Halden & Co"
                  trailing={
                    <>
                      <Button size="sm">Explain it in my own words</Button>
                      <Button size="sm">Add a career break</Button>
                    </>
                  }
                />
                <Row
                  label="Analyst at Brightline, held for 8 months"
                  trailing={<Button size="sm">Explain it in my own words</Button>}
                />
              </Rows>
            </Card>
          </Demo>
          <Demo title="Other spellings">
            <Spellings
              title="Other spellings of Tata Consultancy Services"
              items={spellings}
              hint="A short form, a former name or another script, as you write it. Each one counts as this name when your words are checked."
              fieldLabel="Another spelling"
              addLabel="Add"
              removeLabel={(x) => `Remove the spelling ${x}`}
              onAdd={(x) => {
                const t = x.trim()
                if (spellings.some((y) => y.toLowerCase() === t.toLowerCase()))
                  return 'That spelling is already in the list.'
                setSpellings([...spellings, t])
                return null
              }}
              onRemove={(x) => setSpellings(spellings.filter((y) => y !== x))}
            />
          </Demo>
          <Demo title="Redline" wide>
            <Redline
              before="Led a team of four engineers on the billing system."
              after="Led the team of four engineers on the billing platform and its reports."
            />
            <p className="gallery-note">Added only</p>
            <Redline before="" after="Built the first version of the search service." />
            <p className="gallery-note">Removed only</p>
            <Redline before="Responsible for various duties." after="" />
          </Demo>
          <Demo title="Drawer and toast">
            <div className="gallery-row">
              <Button onClick={() => setDrawer(true)}>Open drawer</Button>
              <Button onClick={() => toast.show('Saved to your library')}>Show a toast</Button>
            </div>
            {drawer && (
              <Drawer
                title="Review changes"
                onClose={() => setDrawer(false)}
                footer={
                  <div className="row">
                    <span className="muted">2 of 2 selected</span>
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
          </Demo>
          <Demo title="Stepper">
            <div className="gallery-stack">
              <Stepper steps={['Sources', 'Facts', 'Direction', 'Target']} current={step} />
              <div className="gallery-row">
                <Button onClick={() => setStep((s) => Math.max(0, s - 1))}>Back</Button>
                <Button onClick={() => setStep((s) => Math.min(4, s + 1))}>Next</Button>
              </div>
            </div>
          </Demo>
          <Demo title="Banner" wide>
            <div className="gallery-stack">
              <Banner>Your data stays in this artifact until you export a backup.</Banner>
              <Banner tone="error">That file could not be read. Check that it is a CareerOS backup.</Banner>
            </div>
          </Demo>
          <Demo title="Empty" wide>
            <Empty title="No roles yet" action={<Button variant="primary">Add a role</Button>}>
              Add a role you are considering and its requirements show up here.
            </Empty>
          </Demo>
        </Section>
      </div>

      {shown && (
        <Canvas title="Fact" closeLabel="Close Details" onClose={() => setFact(null)}>
          <h3 className="type-display gallery-canvas-title">{shown.text}</h3>
          <p className="gallery-quote">“{shown.quote}”</p>
          <p className="gallery-meta">{shown.source}</p>
          <Tag tone={shown.state === 'confirmed' ? 'new' : shown.state === 'unconfirmed' ? 'marker' : 'del'}>
            {STATE_WORD[shown.state]}
          </Tag>
          <Actions>
            {shown.state === 'unconfirmed' && <Button variant="primary">Confirm</Button>}
            <Button>Edit</Button>
          </Actions>
        </Canvas>
      )}
    </div>
  )
}
