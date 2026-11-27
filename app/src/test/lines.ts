// Records for the honesty check tests: an achievement and a skill, confirmed unless the test says otherwise.
// Only tests import this file.
import type { Id, Review } from '../model/types'
import { aRecord } from './builders'

export const ach = (id: Id, text: string, numbers: string[] = [], review: Review = 'confirmed') =>
  aRecord('achievement', { id, text, numbers, review })
export const skill = (id: Id, name: string, review: Review = 'confirmed') => aRecord('skill', { id, name, review })
export { byId as map } from './builders'
