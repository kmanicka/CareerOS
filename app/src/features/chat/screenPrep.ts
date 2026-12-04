import { payFloor, SPONSOR_KEY, WORK_KEY } from '../../domain/dealBreakers'
import { answerIn, sponsorshipOf } from '../../domain/eligibility'
import type { Direction, EligibilityAnswer, Notice, Target } from '../../model/types'
import { NOTICE_WORDS, PAY_CURRENCIES_DIFFER, SPONSOR_SAYS } from '../messages'
import { LEAVE_HELP, PREP_LINES, READY_BLANKS, READY_LEAVE } from './copy'

// The Screen prep card's code-filled lines (#338): work authorisation, sponsorship, place, notice period and pay, from
// the person's stored answers and the posting, in fixed words. They are drawn live, so they change when an answer does,
// and none of these answers is ever sent to Claude (PRD 16 D3).

export interface PrepLine {
  key: 'work' | 'sponsor' | 'place' | 'notice' | 'pay'
  /** What the line is about. */
  label: string
  text: string
  /** Where each figure or answer came from, in words. */
  from: string
}

/** The lines for one job, in the order a recruiter asks them (PRD 9.9). */
export function prepLines(
  target: Target,
  answers: EligibilityAnswer[],
  direction: Direction | null,
  /** The notice period the person gave before 2.5, if any (model/types.ts Prefs). */
  notice: Notice | undefined,
  /** Where the person lives, from their profile: set beside an office the job asks them to come to (#471). */
  home?: string
): PrepLine[] {
  const words = PREP_LINES
  const out: PrepLine[] = []
  const work = answerIn(answers, WORK_KEY, target.id)?.answer
  out.push({
    key: 'work',
    label: words.workLabel,
    text: work === 'yes' ? words.workYes : work === 'no' ? words.workNo : words.workUnknown,
    from: work ? words.fromYourAnswer : words.notAnswered
  })
  const sponsor = answerIn(answers, SPONSOR_KEY, target.id)?.answer
  const says = sponsorshipOf(target).says
  out.push({
    key: 'sponsor',
    label: words.sponsorLabel,
    text: [
      sponsor === 'yes' ? words.sponsorYes : sponsor === 'no' ? words.sponsorNo : words.sponsorUnknown,
      words.postingSays(SPONSOR_SAYS[says]),
      // #466: a next step when the posting is silent and the person needs sponsorship, and help with a "no".
      ...(sponsor === 'yes' && says === 'unknown' ? [words.askEarly] : []),
      ...(sponsor === 'no' ? [words.sponsorHelp] : [])
    ].join(' '),
    from: sponsor ? words.fromYourAnswer : words.notAnswered
  })
  if (target.location?.trim()) {
    const place = target.location.trim()
    const city = (s: string) => s.split(',')[0].trim().toLowerCase()
    // A hybrid or on-site job in another city: the recruiter will ask, and the answer is the person's to give.
    const away = !!home?.trim() && !/\bremote\b/i.test(place) && city(home) !== city(place)
    out.push({
      key: 'place',
      label: words.placeLabel,
      text: away ? `${words.place(place)} ${words.youLive(home!.trim())}` : words.place(place),
      from: away ? words.fromPostingAndProfile : words.fromPosting
    })
  }
  out.push({
    key: 'notice',
    label: words.noticeLabel,
    text: notice ? words.notice(NOTICE_WORDS[notice]) : words.noticeUnknown,
    from: notice ? words.fromYourAnswer : words.notAnswered
  })
  const floor = payFloor(direction)
  const range = target.pay?.trim()
  // Figures in two currencies are never converted or compared (#340).
  const mark = (t?: string) => t?.match(/[$£€₹]/)?.[0]
  const differ = !!floor && !!mark(range) && !!mark(floor.text) && mark(range) !== mark(floor.text)
  out.push({
    key: 'pay',
    label: words.payLabel,
    text: [
      floor ? words.yourFloor(floor.text) : words.noFloor,
      range ? words.theirRange(range) : words.noRange,
      differ ? PAY_CURRENCIES_DIFFER : ''
    ]
      .filter(Boolean)
      .join(' '),
    from:
      [floor ? words.fromYourLimits : '', range ? words.fromPosting : ''].filter(Boolean).join('; ') ||
      words.notAnswered
  })
  return out
}

/** A "Be ready to say" line (#477): the person's own answer, or a blank for their words. Never a CareerOS figure. */
export interface ReadyLine {
  label: string
  /** The answer, or the blank's prompt. */
  text: string
  blank: boolean
  /** Where an answer came from, in words. */
  from?: string
}

/**
 * The interview prep card's "Be ready to say" lines (#477): notice period, pay, place and why you are leaving, which
 * decide offers. Drawn from the same answers as screen prep's; where there is none, a blank for the person's words.
 */
export function readyLines(...args: Parameters<typeof prepLines>): ReadyLine[] {
  const lines = prepLines(...args)
  const words = PREP_LINES
  const line = (key: 'notice' | 'pay' | 'place', label: string): ReadyLine => {
    const l = lines.find((x) => x.key === key && x.from !== words.notAnswered)
    return l ? { label, text: l.text, blank: false, from: l.from } : { label, text: READY_BLANKS[key], blank: true }
  }
  return [
    line('notice', words.noticeLabel),
    line('pay', words.payLabel),
    line('place', words.placeLabel),
    // A shape with blanks, never a reason from CareerOS (#465).
    { label: READY_LEAVE, text: LEAVE_HELP, blank: false }
  ]
}
