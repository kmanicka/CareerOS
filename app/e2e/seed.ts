// The answers Claude would give, seeded into the browser before the app starts (window.__CAREEROS_SEED__).
// Only the local runtime reads it. Fixtures use Jordan Rivera and fictional companies only.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
export const fixture = (p: string) => readFileSync(join(root, 'fixtures', p), 'utf8')
export const fixturePath = (p: string) => join(root, 'fixtures', p)

// The fit and resume fixtures name records by the ids of the unit-test data. The app makes its own ids,
// so the seeded answer looks each one up in the prompt by what the record says.
const REMAP = `
function remap(answer, prompt) {
  var recs = []; var m; var re = /^\\[(rec_[^\\]]+)\\] (\\w+): (.*)$/gm
  while ((m = re.exec(prompt))) recs.push([m[1], m[2] + ': ' + m[3]])
  var reqs = []; re = /^\\[(req_[^\\]]+)\\] \\(/gm
  while ((m = re.exec(prompt))) reqs.push(m[1])
  var map = { req_gate: reqs[0], req_years: reqs[1], req_payments: reqs[2], req_sql: reqs[3], req_comm: reqs[4] }
  var pats = {
    rec_person: /^person:/, rec_pos_senior: /^position: .*Senior Product Manager, Monetization/, rec_pos_growth: /^position: .*Product Manager, Growth/,
    rec_pos_dash: /^position: .*Product Manager, Dashboards/, rec_ach_pricing: /^achievement: .*usage-based pricing/, rec_ach_conv: /^achievement: .*trial-to-active/,
    rec_ach_dash: /^achievement: .*self-serve dashboards/, rec_skill_sql: /^skill: SQL$/, rec_skill_pricing: /^skill: Pricing and packaging$/,
    rec_skill_stakeholder: /^skill: Stakeholder management$/
  }
  Object.keys(pats).forEach(function (k) { var hit = recs.filter(function (r) { return pats[k].test(r[1]) })[0]; if (hit) map[k] = hit[0] })
  var ids = function (xs) { return (xs || []).map(function (x) { return map[x] }).filter(Boolean) }
  var out = JSON.parse(JSON.stringify(answer))
  if (out.items) out.items = out.items.map(function (i) { return Object.assign({}, i, { requirementId: map[i.requirementId], recordIds: ids(i.recordIds) }) })
  if (out.gaps) out.gaps = ids(out.gaps)
  if (out.lines) out.lines = out.lines.map(function (l) { return Object.assign({}, l, { restsOn: ids(l.restsOn) }, l.positionId ? { positionId: map[l.positionId] } : {}) })
  return out
}`

const err = JSON.stringify({ __error: 'unavailable' })

/** The init script. 'good': every Claude task answers from the fixtures. 'down': every one is unavailable. */
export function seedScript(mode: 'good' | 'down'): string {
  if (mode === 'down') {
    return `window.__CAREEROS_SEED__ = { ai: { readResume: ${err}, readPosting: ${err}, assessFit: ${err}, writeResume: ${err}, writeLinkedInEdits: ${err}, readLink: ${err} } }`
  }
  const j = (p: string) => JSON.stringify(JSON.parse(fixture(p)))
  return `${REMAP}
var fitAnswer = ${j('ai/assessFit.acme.json')}
var resumeAnswer = ${j('ai/writeResume.acme.json')}
window.__CAREEROS_SEED__ = { ai: {
  readResume: ${j('ai/readResume.jordan.json')},
  readPosting: ${j('ai/readPosting.acme.json')},
  assessFit: function (p) { return remap(fitAnswer, p) },
  writeResume: function (p) { return remap(resumeAnswer, p) }
} }`
}
