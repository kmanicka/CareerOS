import { basisRule } from './basis'
import { numberWordsRule } from './numberWords'
import { numbersRule } from './numbers'
import { termsRule } from './properTerms'
import { rolesRule } from './roleWords'
import type { LineRule } from './rule'

export type { LineContext, LineFailure, LineProblem, LineRule, RuleProblem } from './rule'

/** The line rules, in the order checkLine runs them. The first problem found is the one reported. */
export const LINE_RULES: readonly LineRule[] = [basisRule, numbersRule, numberWordsRule, termsRule, rolesRule]
