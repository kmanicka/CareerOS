import { plain, recordText, wordsOf } from '../text'
import type { LineRule } from './rule'

const NUMBER_WORDS =
  /(?<![\p{L}\p{N}])(one(?!\s+of(?![\p{L}]))|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds|thousands|millions|billions|dozens|zero|hundred|thousand|million|billion|dozen|half|halved|double|doubled|twice|triple|tripled|quadrupled|tenfold|\p{L}+fold)(?![\p{L}\p{N}])/giu

/** Spelled-out numbers and multipliers in a text, lower case, in order. */
export function numberWordsIn(text: string): string[] {
  return [...plain(text).matchAll(NUMBER_WORDS)].map((m) => m[1].toLowerCase())
}

/** Every spelled-out number or multiplier in a line is a word of the records it rests on. */
export const numberWordsRule: LineRule = (line, recs) => {
  const words = new Set(recs.flatMap((r) => wordsOf(recordText(r))))
  const spelled = numberWordsIn(line.text).find((w) => !words.has(w))
  if (spelled) return { problem: 'number-not-in-records', term: spelled }
}
