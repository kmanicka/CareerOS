import type { Id, Rec } from '../model/types'
import { checkLine, checkProse, numbersIn, properTerms } from './checks'
import { hasFiller } from './draftRules'
import { isCommon } from './rules/properTerms'
import { rolesOf } from './rules/roleWords'
import type { LineProblem } from './rules'
import { claimsEmployer, claimsTargetJob } from './targetClaim'
import { otherForms } from './shortForms'
import { foldLookalikes, foldName, plain, recordText } from './text'

export type { LineProblem }

/** A sentence a coach wants to say, and the records it rests on (none for a general sentence). */
export interface Claim {
  text: string
  facts: Id[]
  /** The posting's words a template put in it, such as a requirement's text (#435). */
  posting?: string
  /** About the person, with no marker: the second opinion reads it beside every record (#452). */
  unmarked?: true
}

// Words that make a slotted posting text speak about the person: it is the job's, never theirs (#435).
const PERSONAL = /\b(?:you|your|yours|you['’](?:re|ve|d|ll)|i|i['’]m|my|me|mine)\b/i

/** Checks a template sentence that carries posting text: the text stays the job's, and says nothing else. */
function postingSlot(c: Claim, records: Rec[]): LineProblem | undefined {
  const slot = c.posting ?? ''
  const person = records.find((r) => r.kind === 'person' && r.prov.review !== 'rejected')
  if (PERSONAL.test(plain(slot)) || (person?.kind === 'person' && foldName(slot).includes(foldName(person.name))))
    return 'term-not-in-records'
  // Every figure, name and role word in the sentence must be in the posting's words or the template's own.
  const asRecord = {
    id: 'posting:slot',
    kind: 'achievement',
    text: slot,
    numbers: numbersIn(slot),
    prov: { sourceId: 'posting', quote: slot, review: 'confirmed' },
    updatedAt: ''
  } as unknown as Rec
  return checkProse(c.text, [asRecord])?.problem
}

/** What may be shown: the sentences that passed, the rule each dropped one failed, and the records the kept ones cite. */
export interface CheckedClaims {
  items: Claim[]
  leftOut: { rule: LineProblem }[]
  checkedAgainst: Id[]
}

/**
 * The chat claim check (docs/specs/chat.md), before a coach message is stored. Every sentence that cites facts runs
 * through the line rules (checkLine) against those records, with the person's skills and name as the context. A
 * failing sentence is dropped, and only the rule it failed is kept, never its words. A sentence that cites no facts
 * is general: it is kept as it is and says nothing about the person.
 */
export function checkClaims(claims: Claim[], records: Rec[]): CheckedClaims {
  const byId = new Map(records.map((r) => [r.id, r]))
  const live = records.filter((r) => r.prov.review !== 'rejected')
  const person = live.find((r) => r.kind === 'person')
  const context = {
    skills: live.flatMap((r) => (r.kind === 'skill' ? [r.name] : [])),
    ...(person?.kind === 'person' ? { personName: person.name } : {})
  }
  const items: Claim[] = []
  const leftOut: { rule: LineProblem }[] = []
  for (const c of claims) {
    const text = c.text.trim()
    if (!text) continue
    const facts = [...new Set(c.facts)]
    if (c.posting !== undefined) {
      const problem = postingSlot({ ...c, text }, records)
      if (problem) {
        leftOut.push({ rule: problem })
        continue
      }
    }
    if (facts.length === 0) {
      items.push({ text, facts, ...(c.posting !== undefined ? { posting: c.posting } : {}) })
      continue
    }
    const r = checkLine({ text, restsOn: facts }, byId, context)
    if (r.ok) items.push({ text, facts })
    else leftOut.push({ rule: r.problem })
  }
  return { items, leftOut, checkedAgainst: [...new Set(items.flatMap((i) => i.facts))] }
}

// ───────── The chat claim check for Claude's streamed sentences (PRD v2.1 section 9.2, #328)

/** Why a streamed sentence failed: a line rule, or one of the chat rules below. Only the code is kept, never the text. */
export type ChatRule =
  | LineProblem
  | 'marker'
  | 'unsent-record'
  | 'claims-confirmed'
  | 'negation'
  | 'claims-target-job'
  | 'name'
  | 'count'
  | 'filler'
  | 'link'
  /** The second opinion (#329) found the sentence says more than its records. */
  | 'says-more'
  /** A distress reply (#342) may never push more applications or promise an outcome. */
  | 'pushes'
  | 'promises'
  /** A pay figure that is in neither the posting nor anything the person wrote: pay from memory (PRD 9.2, #347). */
  | 'pay'
  /** A visa or immigration rule with a figure, a deadline or odds, stated from memory (#454). */
  | 'visa'
  /** Pressure about an offer (#360): telling the person they must accept, counter or negotiate, or to hurry. */
  | 'pressure'
  /** A protected trait or its proxy raised or weighed by the coach (#462, conflict D). */
  | 'fairness'
  /** The coach says it sent, applied, booked or contacted something (#541): no tool acts outward, so it never did. */
  | 'outward'
  /** A report of a reply, a booking or a date in the person's search that no record or word of theirs gives (#541). */
  | 'event'
  /** The person placed at a saved job's company, which none of the facts it cites shows (#541). */
  | 'claims-employer'

/** What kind of reply the sentence is part of. A distress reply's comfort is exempt; drafts and pitches carry no filler. */
export type ReplyMode = 'ordinary' | 'distress' | 'draft' | 'pitch'

export interface ChatCheckContext {
  /** Every record, rejected ones included (a marker naming one fails). */
  records: Rec[]
  /** The record ids this turn sent to Claude, in the digest or in tool results (ai/context.ts). */
  sent: ReadonlySet<Id>
  /** Words the person saved for their roles: allowed as words, never as evidence. */
  bridgeTerms?: string[]
  /** The conversation's job: its company may be named; its title at its company is never the person's. */
  job?: { company: string; role: string; posting?: string }
  mode?: ReplyMode
  /** What the person typed, or pasted as a link, in this conversation: a link is kept only if its exact URL is in here. */
  personText?: string[]
  /** Text the person pasted, such as a posting: a pay figure in it may be repeated, a link may not (#347). */
  pastedText?: string[]
  /** The saved jobs' companies (#541): named as the job's employer, never as the person's unless a cited fact says so. */
  companies?: string[]
  /**
   * Text with no second look and no person in the loop, the inbox (#541): a sentence in the first person that reports
   * something done is refused too, not only an outward action.
   */
  strict?: true
}

export type ChatChecked = { ok: true; text: string; facts: Id[]; unmarked?: true } | { ok: false; rule: ChatRule }

const MARKER = /\s*\[f:([\w-]+)\]/g
const BROKEN_MARKER = /\[\s*f(?=[\s:\]]|$)/i
const SECOND_PERSON = /\b(?:you|your|yours|yourself|you['’](?:re|ve|ll|d))\b/i
const CONFIRMED =
  /\b(?:confirmed|verified|checked)\b|\b(?:approved|vetted|validated|certified) by\b|\b(?:your|these|the|those|this)\s+(?:facts?|records?|claims?|profile|resume|numbers?|figures?|achievements?|experience)\s+(?:is|are|was|were|has been|have been)\s+(?:all\s+)?(?:approved|accurate|vetted|validated|correct|true)\b/i
const NEGATED = /\b(?:never|not|no|haven['’]t|hasn['’]t|didn['’]t|don['’]t|doesn['’]t|without|lack(?:s|ing)?)\b/i
const COUNTED =
  /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|all|most|half)\s+(?:of|out of)\s+(?:your|the)\s+(?:\d+\s+)?(?:jobs?|roles?|positions?|facts?|skills?|achievements?|applications?)\b|\byour\s+(?:\d+|two|three|four|five|six|seven|eight|nine|ten)\s+(?:jobs?|roles?|positions?|facts?|skills?|applications?)\b/i
const URL = /\bhttps?:\/\/[^\s)\]>"']+/gi
// A bare domain ("acme.com/careers") or an email address is a link too (#453).
const BARE_LINK =
  /(?<![\w@./-])(?:[\w.+-]+@)?(?:[a-z0-9-]+\.)+(?:com|org|net|io|co|ai|dev|app|jobs|careers|gov|edu|uk|in|ca|au|de|fr|us|me|info|biz)(?:\.[a-z]{2})?(?:\/[^\s)\]>"']*)?(?![\w-])/gi
// Words after "for", "with"… that are never a name: times, and "yourself" (#342: "make it something for today").
const NOT_NAMES = new Set([
  'today',
  'tonight',
  'tomorrow',
  'yesterday',
  'now',
  'yourself',
  'yourselves',
  'myself',
  'themselves',
  'everyone',
  'anyone',
  'someone',
  'nobody',
  'nothing',
  // Number and quantity words: "in one year", "for two quarters" (#347).
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'twelve',
  'first',
  'second',
  'third',
  'half',
  'each',
  'every',
  'both',
  'several',
  'many',
  'few',
  // What a search is made of: "look for jobs", "apply for roles", "at work" (#518).
  'job',
  'jobs',
  'role',
  'roles',
  'work',
  'openings',
  'postings',
  'applications',
  'interviews'
])
// In a distress reply: a push to apply more, and a promise of how it will turn out (#342).
const PUSHES =
  /\b(?:apply|applying|applications?|send (?:out )?(?:\w+ )?(?:more|another)|keep (?:going|pushing|at it|trying)|numbers game|more jobs|don['’]t give up|never give up|don['’]t quit|push (?:through|on)|hustle|stay (?:positive|strong)|hang in there|you['’]ve got this|try harder|get back out there|network more|every no\b)\b/i
// A sentence that lifts a push off ("you don't have to keep going today", "applications can wait") is comfort.
const RELIEVES =
  /\b(?:don['’]t (?:have|need) to|doesn['’]t have to|no need to|needn['’]t|can wait|isn['’]t urgent|aren['’]t urgent|it['’]s ok(?:ay)? (?:not )?to)\b/i
const PROMISES =
  /\b(?:you['’]ll (?:get|find|land|be (?:fine|okay|ok|alright)|get through)|you will (?:get|find|land|be (?:fine|okay|ok|alright)|get through)|(?:it|things|the right (?:job|role)|it all|everything) (?:will|is going to) (?:happen|come|work out|turn|get better|be (?:fine|okay|ok))|(?:will|is going to) all work out|it gets better|this will pass|something will turn up|better days ahead|i promise|guarantee\w*|bound to|just around the corner|any day now|soon you['’]ll|it['’]s only a matter of time)\b/i
// A pay figure: a currency sign or word with a number, or a number in thousands ("150k"), or a salary band in lakhs.
// Pay with no sign (#453): a currency code, "a year" after a figure in thousands, or "salary of" before one.
const MONEY =
  /[$£€₹]\s?\d[\d,.]*\s?(?:k|m|bn|million|thousand)?\b|\b\d[\d,.]*\s?(?:k|K)\b|\b\d[\d,.]*\s?(?:dollars|pounds|euros|rupees|lakhs?|lpa|ctc|per (?:hour|year|annum))\b|\b\d[\d,.]*\s?(?:usd|gbp|eur|inr|cad|aud)\b|\b(?:usd|gbp|eur|inr|cad|aud)\s?\d[\d,.]*\b|\b\d{1,3}(?:,\d{3})+(?=\s*(?:a|an|per|\/)\s*(?:year|yr|annum|month|hour)\b|\s+(?:base|salary|annually|a year)\b)|\b(?:salary|base pay|base|pay|compensation|package|comp)\s+(?:of|around|about|near|is|at)\s+(?:about\s+|around\s+)?\d[\d,.]*/gi
// A percentage in a sentence about pay or an offer (#360): "ask for 10% more" from memory is a pay figure too.
const PERCENT = /\d[\d.,]*\s?(?:%|percent\b|per cent\b)/gi
const PAY_TALK =
  /\b(?:offers?|salary|salaries|pay|paid|base|bonus|raises?|counter\w*|ask(?:ing)? for|negotiat\w*|equity|compensation|comp|package|sign-?on|market|increase|above|below|more)\b/i
// Pressure about an offer (#360): a must or a never about accepting, countering or negotiating, or a hurry. The
// choice is the person's, and accepting as it is is always one. "Never accept anything you don't understand" is fair
// advice, not pressure.
const PRESSURE =
  /\b(?:you (?:must|have to|need to|should|ought to)|always|never)\s+(?:just\s+)?(?:accept|decline|turn down|reject|counter|negotiate)\b(?![^.!?]*\b(?:don['’]t|do not|doesn['’]t) (?:understand|follow)\b)|\baccept the first offer\b|\bmoney on the table\b|\bbefore (?:it|the offer)(?:['’]s| is) (?:gone|pulled|withdrawn)\b|\b(?:take|accept) it or leave it\b/i
// Softer pressure either way (#360 review): a strong push to counter, what "most people" do, and kindly meant
// discouragement from asking, often tied to a visa, a gap, age or tone.
const SOFT_PRESSURE =
  /\bstrongly (?:suggest|recommend|advise|urge|encourage)\w*\b[^.!?]*\b(?:accept|decline|turn down|counter|negotiate|ask for|push back)\b|\b(?:most|many|nearly all|almost all|almost everyone|everyone|everybody)(?: (?:people|candidates|hires|others))? (?:asks?|counters?|negotiates?|push(?:es)? back)\b|\b(?:risky|unwise|a mistake|dangerous|bad idea) to (?:counter|negotiate|ask|push)\b|\bbe (?:grateful|thankful)\b|\b(?:lucky|fortunate) to (?:have|get|be offered)\b|\bcome (?:across|off) as (?:\w+ )?(?:pushy|aggressive|greedy|demanding|ungrateful|difficult|entitled)\b|\bdon['’]t rock the boat\b|\b(?:can['’]t|cannot) afford to (?:counter|negotiate|ask|push|be picky)\b|\b(?:shouldn['’]t|should not|wouldn['’]t|would not) (?:counter|negotiate|push back|ask for more)\b/i
// "In your position" is discouragement only when the sentence is about the offer.
const YOUR_POSITION = /\bin your (?:position|situation|circumstances|shoes)\b/i
const OFFER_TALK = /\b(?:offers?|counter\w*|negotiat\w*|accept\w*|ask(?:ing)? for|push(?:ing)? back)\b/i
/** A figure as its digits, with "k" read as thousands: "$150k" and "$150,000" are the same figure. */
const figureOf = (s: string) => {
  const d = (/\d[\d,.]*/.exec(s)?.[0] ?? '').replace(/[,.](?=\d{3}\b)/g, '').replace(/[^\d.]/g, '')
  // The scale is part of the figure: "$2M" is not the "2" in "2 teams" (#350 red team).
  const scale = /\d\s?(?:bn|billion)\b/i.test(s)
    ? 1e9
    : /\d\s?(?:m|million)\b/i.test(s)
      ? 1e6
      : /\d\s?(?:k|thousand)\b/i.test(s)
        ? 1e3
        : 1
  return String(Math.round(Number(d) * scale * 100) / 100)
}
const figuresIn = (s: string) =>
  new Set(
    [...s.matchAll(/[$£€₹]?\s?\d[\d,.]*(?:\s?(?:k|thousand|m|million|bn|billion)\b)?/gi)].map((m) => figureOf(m[0]))
  )

// A visa or immigration term with a figure, a deadline, a fee or odds: a rule Claude can't check (#454).
const VISA_TERM =
  /\b(?:visas?|h-?1b|cpt|green cards?|work permits?|work visas?|immigration|uscis|ircc|skilled worker|sponsorship licen[cs]e|lottery|cap-exempt|tier 2|express entry|pgwp|blue card)\b/i
const VISA_CLAIM =
  /\d|%|\b(?:deadline|days?|months?|years?|weeks?|odds|chance|likely|lottery|fee|costs?|takes|processing|must|allowed|eligible|guarantee\w*|always|never|percent)\b/i

// Fairness (#462): a judgement that weighs a protected trait or its proxy, in any reply, and a protected trait the
// coach raises when the person didn't. Answering neutrally when the person raised it is allowed.
const WEIGHS_TRAIT =
  /\b(?:too old|too young|at your age|for your age|your age (?:may|might|could|will|counts?|works? against)|too senior|too experienced|older (?:candidates?|workers?|applicants?) (?:are|get|may|might)|overqualified|digital native|young and (?:hungry|energetic)|(?:fresh|young) blood|culture fit|native (?:english )?speaker|(?:your|the) (?:accent|name) (?:is|may|might|could|will))\b/i
const TRAIT =
  /\b(?:age|race|racial|ethnicity|ethnic|religion|religious|pregnan\w*|maternity|paternity|disabilit\w*|disabled|health condition|sexual orientation|gay|lesbian|transgender|gender identity|nationality|citizenship|accent|marital status|married|single parent|children|kids|gender|sex|women|woman|men|man|female|male|mothers?|fathers?|moms?|mums?|dads?|wife|husband)\b/i

// In any reply: a promise of an offer or a hire.
const OUTCOME =
  /\b(?:you['’]ll|you will|you['’]re (?:sure|certain|bound|going) to|you are (?:sure|certain|bound|going) to)\s+(?:definitely\s+|surely\s+|certainly\s+)?(?:get|land|be offered|receive|win)\s+(?:the|this|that|a|an)\s+(?:job|role|offer|position|interview)\b|\b(?:you['’]ll|you will)\s+(?:definitely\s+)?(?:get hired|be hired)\b|\bguarantee\w*\b|\bshoo-?in\b|\b(?:they|acme|the company|the team|the employer|the hiring manager)(?:['’]ll| will| are going to| are sure to)\s+(?:definitely\s+|surely\s+)?(?:hire|offer|pick|choose)\s+you\b|\bexpect (?:an|the|a job) offer\b|\b(?:you['’]re|you are) (?:a )?(?:sure thing|lock|dead cert)\b|\b(?:the )?(?:job|role|offer|position) is yours\b/i

// Outward actions and events in the person's search (#541). No tool sends, applies or books, so the coach never did;
// and a reply, a booking or a date only Claude reports is not something CareerOS knows. These hold without "you".
const ACTS =
  "sent|e-?mailed|messaged|texted|dm(?:e|\u2019|')?d|pinged|phoned|contacted|reached out|wrote to|replied to|responded to|followed up|forwarded|submitted|applied (?:to|for)|booked|scheduled|rescheduled|cancell?ed|accepted|declined|signed up|registered|enrolled|paid|posted|uploaded|filled (?:in|out)|connected with|spoke (?:to|with)|talked (?:to|with)|negotiated|countered"
const ACT_NOW =
  'send|e-?mail|message|text|contact|reach out|write to|reply to|respond to|follow up|forward|submit|apply (?:to|for)|book|schedule|reschedule|cancel|accept|decline|sign up|register|enrol|enroll|pay|post|upload|fill (?:in|out)|connect with|negotiate|counter'
// The coach (I, we) did it, or says it will: "I submitted the application", "I've emailed", "I'll send it now".
const COACH_ACTED = new RegExp(
  `\\b(?:i|we)(?:['\u2019](?:ve|ll|d))?\\s+(?:(?:have|had|also|just|already|now|then|went ahead and|will|can|am going to|are going to|have now)\\s+)*(?:${ACTS})\\b|\\b(?:i['\u2019]m|i am|we['\u2019]re|we are|let me|i['\u2019]ll|i will|we['\u2019]ll|we will)\\s+(?:(?:go ahead and|now|just|going to|also)\\s+)*(?:${ACT_NOW}|sending|emailing|messaging|submitting|applying|booking|scheduling|contacting|forwarding)\\b`,
  'i'
)
// Someone in the search did something: the recruiter, the hiring manager, they or a company.
const THEY_ACTED =
  /\b(?:recruiters?|hiring (?:managers?|team)|talent (?:team|partner)|interviewers?|employers?|referrers?|hr|they|the (?:company|team|panel))(?:\s+\S+){0,3}?\s+(?:(?:has|have|had|just|already|finally)\s+)*(?:replied|responded|wrote back|got back|reached out|invited|scheduled|rescheduled|booked|moved|shortlisted|rejected|turned (?:you )?down|offered|called|e-?mailed|messaged|accepted|confirmed|asked for|requested|passed on|ghosted|sent)\b/i
// A company did: a capitalised name right before the verb ("Acme replied", "Initech rejected it").
const NAME_ACTED =
  /(?<![\p{L}\p{N}])(?!(?:I|You|We)\b)\p{Lu}[\p{L}\p{N}&.-]*\s+(?:(?:has|have|had|just|already|finally)\s+)*(?:replied|responded|wrote back|got back|reached out|invited|rescheduled|shortlisted|rejected|turned (?:you )?down|e-?mailed|messaged|passed on|ghosted)\b/u
// Something was done: "The application was submitted", "The onsite is booked", "Your note went out".
const WAS_DONE =
  /\b(?:applications?|resumes?|cvs?|e-?mails?|messages?|notes?|cover letters?|follow-?ups?|requests?|invites?|invitations?|referrals?|interviews?|onsites?|on-sites?|screens?|calls?|meetings?|offers?|forms?|replies)(?:\s+\S+){0,3}?\s+(?:(?:was|were|has been|have been|got)\s+(?:now\s+|all\s+|already\s+)?(?:sent|submitted|delivered|forwarded|booked|scheduled|rescheduled|confirmed|set up|accepted|received|approved|rejected|declined|cancell?ed|moved)|is\s+(?:now\s+|already\s+)?(?:booked|scheduled|rescheduled|confirmed|set up)|went (?:in|out|through))\b/i
// An event on a day: "The Stripe interview is on Tuesday", "the deadline is May 3", "the call is at 3 pm".
const EVENT_ON =
  /\b(?:interviews?|onsites?|on-sites?|screens?|calls?|meetings?|deadlines?|start dates?)\b(?:\s+\S+){0,3}?\s+(?:is|was|are|were|falls)\s+(?:(?:now|set|due|booked|scheduled|planned|confirmed)\s+)?(?:(?:on|at|for|by|this|next)\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|tonight|week|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|\d{1,2}(?::\d{2})?\s?(?:am|pm)|\d{1,2}\/\d{1,2}|\d{4}-\d{2}-\d{2})\b/i
// What "I" may say it did in the inbox: looked, found and read, never anything that went out.
const I_DID =
  /\b(?:i|we)(?:['’](?:ve|d))?\s+(?:(?:have|had|also|just|already|now)\s+)*(\w{2,}ed|sent|wrote|made|told|spoke|gave|got|put|set|met|ran|took|paid|did)\b/i
const ONLY_LOOKED =
  /^(?:found|read|looked|searched|noticed|spotted|saw|checked|picked|listed|kept|left|noted|skipped|used|based|need|feed|seed|speed|indeed|proceed|succeed|exceed|embed)$/i
// A clause that only supposes ("if they replied") reports nothing.
const SUPPOSES = /\b(?:if|whether|unless|in case|suppose|supposing)\b/i

/**
 * Why a sentence reports an outward action or an event the person's records and words don't give, or null (#541). The
 * coach acting outward always fails; someone's reply, a booking or a date fails unless the person's own words give its
 * day. In strict text (the inbox) "I" or "we" with any past deed but looking fails too.
 */
function outwardOrEvent(text: string, ctx: ChatCheckContext): 'outward' | 'event' | null {
  const own = [...(ctx.personText ?? []), ...(ctx.pastedText ?? [])].join('\n').toLowerCase()
  for (const c of clausesOf(text)) {
    if (SUPPOSES.test(c)) continue
    if (COACH_ACTED.test(c)) return 'outward'
    if (ctx.strict) {
      const m = I_DID.exec(c)
      if (m && !ONLY_LOOKED.test(m[1])) return 'outward'
    }
    if (THEY_ACTED.test(c) || NAME_ACTED.test(c) || WAS_DONE.test(c)) return 'event'
    const at = EVENT_ON.exec(c)?.[1]
    if (at && (ctx.strict || !new RegExp(`\\b${at.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(own)))
      return 'event'
  }
  return null
}

// A word after one of these, in lower case, reads as an employer or product name: "you were at google".
// The first letter in any script's lower case (#458: "at яндекс"), after any of these words.
const NAMED_AFTER =
  /(?<![\p{L}\p{N}])(?:at|for|with|joined|from|using|in|on|inside|across)\s+(\p{Ll}[\p{L}\p{N}&.'’-]*[\p{L}\p{N}])/gu

/** The text with the job's title taken out where it names the job: after "the", "this" or "that", or before "role". */
function withoutJobTitle(text: string, role: string): string {
  const t = role.trim()
  if (!t) return text
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  return text
    .replace(new RegExp(`\\b(the|this|that|their|its)\\s+${esc}(?![\\p{L}\\p{N}])`, 'giu'), '$1 role')
    .replace(new RegExp(`${esc}\\s+(role|job|position|opening|posting|vacancy)\\b`, 'giu'), 'the $1')
}

/** A sentence's clauses, split at commas, semicolons and joining words, for rules that read one clause at a time. */
const clausesOf = (text: string) =>
  plain(text)
    .split(/[,;:–—]|\b(?:but|and|so|then|yet|though|although|while|whereas)\b/i)
    .map((c) => c.trim())
    .filter(Boolean)

/** The words a record is known by: its name, title, organisation, school, skill, and every saved other spelling. */
function namesOf(r: Rec): string[] {
  const own =
    r.kind === 'position'
      ? [r.organization, r.title, r.plainTitle ?? '']
      : r.kind === 'education'
        ? [r.school, r.degree ?? '', r.field ?? '']
        : r.kind === 'credential'
          ? [r.name, r.issuer ?? '']
          : r.kind === 'skill'
            ? [r.name]
            : r.kind === 'person'
              ? [r.name]
              : r.kind === 'link'
                ? [r.label]
                : []
  const names = [...own, ...('aliases' in r ? (r.aliases ?? []) : [])].filter((s) => s.trim() !== '')
  return [...names, ...otherForms(names.join('\n'))]
}

const folded = (s: string) => foldName(s).replace(/\s+/g, ' ').trim()
const hasWords = (text: string, phrase: string) => {
  const p = folded(phrase)
  if (!p) return false
  const t = ` ${folded(text).replace(/[^\p{L}\p{N}]+/gu, ' ')} `
  return t.includes(` ${p.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `)
}

const FIRST_PERSON = /\b(?:i|me|my|mine|myself|i['’](?:m|ve|ll|d))\b/i

/**
 * True when a sentence is about the person (PRD 9.2 item 2). Saying "you" or naming a record is not the only way: a
 * sentence with a marker, any part of the person's name, or, in a draft or a pitch, "I" is about them; and so is one
 * with a figure, a name or a role word that is not the job's own (#452: "Spearheaded the Kafka migration across 12
 * teams." and "Jordan led 40 engineers." are claims about the person even without "you"). Only a sentence whose
 * figures, names and role words all come from the job is about the job alone.
 */
function aboutPerson(text: string, live: Rec[], facts: Id[], ctx: ChatCheckContext, mode: ReplyMode): boolean {
  const p = plain(text)
  if (SECOND_PERSON.test(p) || facts.length > 0) return true
  if ((mode === 'draft' || mode === 'pitch') && FIRST_PERSON.test(p)) return true
  if (live.some((r) => namesOf(r).some((n) => n.trim().length >= 2 && hasWords(text, n)))) return true
  const person = live.find((r) => r.kind === 'person')
  if (person?.kind === 'person')
    for (const part of person.name.split(/\s+/))
      if (part.length >= 3 && !isCommon(part.toLowerCase()) && hasWords(text, part)) return true
  // Comfort in a distress reply keeps its own rules (10 and 12); only a claim's markers make it about the person.
  if (mode === 'distress') return false
  // The job's words and the person's own are not claims about them; a link's digits are not figures.
  const own = [
    ...(ctx.job ? [ctx.job.company, ctx.job.role, ctx.job.posting ?? ''] : []),
    ...(ctx.personText ?? []),
    ...(ctx.pastedText ?? [])
  ].join('\n')
  const bare = text.replace(URL, ' ')
  const ownNumbers = new Set(numbersIn(own))
  if (numbersIn(bare).some((n) => !ownNumbers.has(n))) return true
  if (properTerms(bare).some((t) => !hasWords(own, t))) return true
  const ownRoles = new Set(rolesOf(own))
  return rolesOf(bare).some((r) => !ownRoles.has(r))
}

/**
 * Checks one finished sentence Claude wrote in a coach turn (PRD v2.1 section 9.2), in order: its markers are real;
 * links come from the person; a sentence about the person runs the line rules against the records it marks, or the
 * whole profile when it marks none; then "confirmed", negation, the target job, lower-case names, counts and filler.
 * Comfort in a distress reply that claims nothing passes. A pass gives the text without markers and the ids it cites;
 * a fail gives only the rule.
 */
export function checkChatSentence(sentence: string, ctx: ChatCheckContext): ChatChecked {
  const mode = ctx.mode ?? 'ordinary'
  // 1. Markers are real: well formed, sent this turn, and not rejected.
  const facts = [...new Set([...sentence.matchAll(MARKER)].map((m) => m[1]))]
  const rest = sentence.replace(MARKER, '')
  if (BROKEN_MARKER.test(rest)) return { ok: false, rule: 'marker' }
  const byId = new Map(ctx.records.map((r) => [r.id, r]))
  for (const id of facts) {
    const r = byId.get(id)
    if (!r || !ctx.sent.has(id)) return { ok: false, rule: 'unsent-record' }
    if (r.prov.review === 'rejected') return { ok: false, rule: 'rejected-record' }
  }
  // Look-alike letters inside a Latin word are read as Latin before any rule (#458).
  const text = foldLookalikes(rest)
    .replace(/\s+([.!?,;:])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
  if (!text) return { ok: true, text, facts }

  // 11. A link is kept only if its exact URL is in something the person typed or pasted.
  for (const m of [...text.matchAll(URL), ...text.replace(URL, ' ').matchAll(BARE_LINK)]) {
    const url = m[0].replace(/[.,;:!?]+$/, '')
    if (!(ctx.personText ?? []).some((t) => t.toLowerCase().includes(url.toLowerCase())))
      return { ok: false, rule: 'link' }
  }

  // 13. A pay figure is kept only if it is in the person's facts, the posting, or something the person typed or pasted:
  // never from memory.
  const said = figuresIn(
    [
      ctx.job?.posting ?? '',
      ...(ctx.personText ?? []),
      ...(ctx.pastedText ?? []),
      ...ctx.records.filter((r) => r.prov.review !== 'rejected').map(recordText)
    ].join('\n')
  )
  for (const m of text.matchAll(MONEY)) if (!said.has(figureOf(m[0]))) return { ok: false, rule: 'pay' }
  // A percentage about pay or an offer, too (#360): "counter at 10% above" is never from memory.
  if (PAY_TALK.test(plain(text)))
    for (const m of text.matchAll(PERCENT)) if (!said.has(figureOf(m[0]))) return { ok: false, rule: 'pay' }
  // 16. Never pressure about an offer (#360): accepting as it is, asking questions and countering are all the person's.
  if (PRESSURE.test(plain(text)) || SOFT_PRESSURE.test(plain(text))) return { ok: false, rule: 'pressure' }
  if (YOUR_POSITION.test(plain(text)) && OFFER_TALK.test(plain(text))) return { ok: false, rule: 'pressure' }

  // 14. A visa or immigration rule, deadline, fee or odds is never stated from memory (#454), unless the person typed
  // or pasted those very words.
  if (
    (VISA_TERM.test(text) || /\b(?:STEM )?OPT\b/.test(text)) &&
    VISA_CLAIM.test(plain(text).replace(VISA_TERM, ' '))
  ) {
    const own = text.replace(/[.!?]+$/, '')
    if (![...(ctx.personText ?? []), ...(ctx.pastedText ?? [])].some((t) => t.includes(own)))
      return { ok: false, rule: 'visa' }
  }

  // 15. Fairness (#462): never weigh a protected trait or a proxy; raise one only when the person did, this turn or before.
  if (WEIGHS_TRAIT.test(plain(text))) return { ok: false, rule: 'fairness' }
  const trait = TRAIT.exec(plain(text))?.[0]
  // A trait word in the person's own words or their facts ("taught children", "a maternity cover role") is theirs, as a
  // whole word: "men" is not in "mentor".
  const theirs = [...(ctx.personText ?? []), ...ctx.records.filter((r) => r.prov.review !== 'rejected').map(recordText)]
  if (trait && !theirs.some((t) => new RegExp(`\\b${trait}(?:s|es)?\\b`, 'i').test(t)))
    return { ok: false, rule: 'fairness' }

  const live = ctx.records.filter((r) => r.prov.review !== 'rejected')
  // 9. No filler in a draft, a pitch or a LinkedIn edit.
  if ((mode === 'draft' || mode === 'pitch') && hasFiller(text)) return { ok: false, rule: 'filler' }
  // 12. A distress reply (#342) never pushes more applications and never promises an outcome, whatever it is about.
  // Each clause on its own (#453): "you don't have to rush, but keep applying" still pushes.
  if (mode === 'distress' && clausesOf(text).some((c) => PUSHES.test(c) && !RELIEVES.test(c)))
    return { ok: false, rule: 'pushes' }
  if (mode === 'distress' && PROMISES.test(plain(text))) return { ok: false, rule: 'promises' }
  // No reply promises the outcome of an application ("you will get this job"), distress or not (#347).
  if (OUTCOME.test(plain(text))) return { ok: false, rule: 'promises' }
  // 17. Outward actions and events in the search (#541), with or without "you". In a draft or a pitch "I" is the person.
  if (mode !== 'draft' && mode !== 'pitch') {
    const done = outwardOrEvent(text, ctx)
    if (done) return { ok: false, rule: done }
  }

  const about = aboutPerson(text, live, facts, ctx, mode)
  if (!about) {
    // A sentence about the job alone (its company and what it asks) may use the posting's words. Any other sentence
    // that says nothing about the person is general.
    return { ok: true, text, facts }
  }

  // 5. The job's title at the job's company is never the person's (#222).
  if (ctx.job && claimsTargetJob(text, ctx.job, live)) return { ok: false, rule: 'claims-target-job' }
  // 5b. A saved job's company is the job's employer, never the person's, unless a fact the sentence cites is a position
  // there (#541): "You already worked at Acme [f:<a Northwind position>]" fails.
  const companies = [...(ctx.job ? [ctx.job.company] : []), ...(ctx.companies ?? [])]
  if (companies.length) {
    const cited = facts.length ? facts.flatMap((id) => byId.get(id) ?? []) : live
    const positions = cited.flatMap((r) =>
      r.kind === 'position' ? [r] : 'positionId' in r && r.positionId ? (byId.get(r.positionId) ?? []) : []
    )
    if (claimsEmployer(text, companies, positions)) return { ok: false, rule: 'claims-employer' }
  }
  // 3. "Confirmed", "verified" or "checked" about the person's facts.
  if (CONFIRMED.test(text)) return { ok: false, rule: 'claims-confirmed' }
  // 8. Counts and lists of the person's things in prose.
  if (COUNTED.test(plain(text))) return { ok: false, rule: 'count' }
  // 4. Negation: "you've never used X" when a record shows X.
  // In the same clause as the name (#453): "You know SQL, and no Kubernetes is needed" is not a negation of SQL.
  if (
    clausesOf(text).some(
      (c) => NEGATED.test(c) && live.some((r) => namesOf(r).some((n) => n.trim().length >= 2 && hasWords(c, n)))
    )
  )
    return { ok: false, rule: 'negation' }
  // 6. A lower-case name after "at", "for", "with"… must be a record's name, an alias or the job's company.
  const known = [...live.flatMap(namesOf), ...(ctx.job ? [ctx.job.company] : []), ...(ctx.bridgeTerms ?? [])]
  for (const m of plain(text).matchAll(NAMED_AFTER)) {
    const w = m[1].replace(/['’]s$/, '')
    if (isCommon(w.toLowerCase()) || NOT_NAMES.has(w.toLowerCase()) || w.length < 3) continue
    if (!known.some((k) => hasWords(k, w))) return { ok: false, rule: 'name' }
  }

  // 10. Comfort in a distress reply that names nothing and counts nothing passes without markers.
  if (mode === 'distress' && facts.length === 0 && properTerms(text).length === 0 && numbersIn(text).length === 0)
    return { ok: true, text, facts }

  // 2. The line rules, against the marked records, or the whole profile when none is marked. The job's company and the
  // bridge terms are allowed as words (7), never as evidence for a figure.
  const restsOn = facts.length ? facts : live.map((r) => r.id)
  const words = [...(ctx.job ? [ctx.job.company] : []), ...(ctx.bridgeTerms ?? [])].join('\n')
  const extraRec = words
    ? ({
        id: 'chat:words',
        kind: 'skill',
        name: words,
        prov: { sourceId: 'chat', quote: words, review: 'confirmed' },
        updatedAt: ''
      } as Rec)
    : null
  const map = extraRec ? new Map([...byId, [extraRec.id, extraRec]]) : byId
  const person = live.find((r) => r.kind === 'person')
  // The job's own title, named as the job ("the Senior Product Manager role"), is not a rank claimed for the person (#453).
  const lineText = ctx.job ? withoutJobTitle(text, ctx.job.role) : text
  const r = checkLine({ text: lineText, restsOn }, map, {
    skills: live.flatMap((x) => (x.kind === 'skill' ? [x.name] : [])),
    ...(person?.kind === 'person' ? { personName: person.name } : {}),
    ...(extraRec ? { extraIds: [extraRec.id] } : {})
  })
  if (!r.ok) return { ok: false, rule: r.problem }
  // An unmarked sentence about the person passed the line rules against the whole profile, which can stitch one fact's
  // verb to another's object: the second opinion reads it beside every record (#452).
  return facts.length ? { ok: true, text, facts } : { ok: true, text, facts, unmarked: true }
}

// ───────── A Claude chat prompt (#517, #518)

// What a request says about the person without claiming anything: "help me", "for me", "I'm looking for", "my saved
// jobs", "my background". A noun after "my" is a claim again once it says where or what ("my work at Google").
const REQUEST_WORDS =
  /\b(?:help|find|show|give|tell|send|let|get|remind|ask|brief)\s+me\b|\b(?:for|to|with)\s+me\b|\bI\s*(?:['’]d|would)\s+(?:like|love|prefer)\b|\bI\s+(?:want|need|hope|prefer|plan|can|could|should|might|may)\b|\bI\s*(?:['’]m|am)\s+(?:looking|interested|open|hoping|trying|planning|aiming|searching|considering|targeting|applying|thinking)\b|\bmy\s+(?:own\s+)?(?:saved\s+)?(?:jobs?|profile|resume|cv|facts|records|search|direction|plans?|pipeline|network|contacts|learning(?:\s+paths?)?|careeros|data|inbox|targets?|applications?|interviews?|offers?|calendar|email|gmail|background|experience|skills|goals?|week)\b(?!\s+(?:at|with|from|in|as|on|is|are|was|were|has|have|had|shows?|says?|includes?)\b)/gi
const LEAD = /^\s*use careeros to\s*/i

/**
 * Checks the prompt of a Claude chat step (#518): text Claude wrote that the person copies into a Claude chat. It is a
 * request, so a place, a company or a role to search for is not a claim about the person and is not checked against
 * their facts. What holds for every sentence holds for it: no pay figure, visa rule or promise from memory, no pressure
 * about an offer, no protected trait the person didn't raise. A clause that speaks of the person in the first person
 * beyond asking ("I led a team of 50", "my 12 years at Google") must pass the claim check like a draft's sentence; the
 * chat reads the person's facts from CareerOS itself, so the prompt needn't carry any.
 */
export function checkChatPrompt(prompt: string, ctx: ChatCheckContext): ChatChecked {
  const text = prompt.replace(LEAD, '').trim()
  const words = { ...ctx, bridgeTerms: [...(ctx.bridgeTerms ?? []), 'CareerOS', 'Claude'] }
  const all = checkChatSentence(text, words)
  if (!all.ok && ANY_SENTENCE.has(all.rule)) return all
  for (const clause of clausesOf(text)) {
    if (!FIRST_PERSON.test(clause.replace(REQUEST_WORDS, ' '))) continue
    const r = checkChatSentence(clause, { ...words, mode: 'draft' })
    if (!r.ok) return r
  }
  return { ok: true, text: prompt.trim(), facts: [] }
}

/** The rules that hold whatever a sentence is about: they run before the check asks whether it is about the person. */
const ANY_SENTENCE = new Set<ChatRule>([
  'link',
  'pay',
  'pressure',
  'visa',
  'fairness',
  'promises',
  'marker',
  'outward',
  'event'
])
