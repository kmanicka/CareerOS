import { describe, expect, it } from 'vitest'
import { basisRule } from './basis'
import { LINE_RULES } from './index'
import { numberWordsRule } from './numberWords'
import { numbersRule } from './numbers'
import { termsRule } from './properTerms'
import { rolesRule } from './roleWords'

describe('the line rule registry', () => {
  it('runs the rules in the order checkLine has always used', () => {
    expect(LINE_RULES).toEqual([basisRule, numbersRule, numberWordsRule, termsRule, rolesRule])
  })
})
