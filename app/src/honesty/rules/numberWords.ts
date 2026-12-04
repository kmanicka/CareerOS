import { plain, recordText, wordsOf } from '../text'
import type { LineRule } from './rule'

const NUMBER_WORDS =
  /(?<![\p{L}\p{N}])(one(?!\s+of(?![\p{L}]))|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds|thousands|millions|billions|dozens|zero|hundred|thousand|million|billion|dozen|half|halved|double|doubled|twice|triple|tripled|quadrupled|tenfold|\p{L}+fold|first(?!-(?:party|time|line|class|hand))|second|third(?!-party)|fourth|fifth|sixth|seventh|eighth|ninth|tenth|thirds|(?<=(?<!(?:in|within|for|per|each|every|over|after|than|last|next|this)\s+)(?:a|one)[\s-]+)quarter|largest|biggest|highest|lowest|fastest|top(?![-\s]+(?:of[-\s]+(?:the[-\s]+)?funnel|down|level|line)(?![\p{L}])))(?![\p{L}\p{N}])/giu

// "First" that orders advice, not a fact: "First, …" opening a sentence, and "first step" (#518). It counts nothing.
const SEQUENCE = /^(\s*)first(?=\s*,)|\bfirst(?=\s+steps?\b)/gi

/** Spelled-out numbers and multipliers in a text, lower case, in order. */
export function numberWordsIn(text: string): string[] {
  return [...plain(text).replace(SEQUENCE, '$1').matchAll(NUMBER_WORDS)].map((m) => m[1].toLowerCase())
}

/** Every spelled-out number or multiplier in a line is a word of the records it rests on. */
export const numberWordsRule: LineRule = (line, recs) => {
  const words = new Set(recs.flatMap((r) => wordsOf(recordText(r))))
  const spelled = numberWordsIn(line.text).find((w) => !words.has(w))
  if (spelled) return { problem: 'number-not-in-records', term: spelled }
}
