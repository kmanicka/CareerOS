import { Button, Card, Row, Rows } from '../../ui'
import { jobVerdict } from '../../domain/dealBreakers'
import { isEmpty, shortlist } from '../../domain/shortlist'
import { titleOf } from '../../domain/targets'
import type { Message, Target } from '../../model/types'
import { SHORTLIST, SHORTLIST_EMPTY, SHORTLIST_GROUPS, SHORTLIST_NOTE } from '../messages'
import type { MessageActions } from './actions'
import { explainOf } from './glossary'
import { SkipLine } from './JobCards'
import { NEXT_LEAD, NOTHING_READ, OPEN, REPLY_WORDS, openJobIn, shortlistTitle } from './copy'
import { nextStepOf } from './job'

const GROUPS = ['thisWeek', 'afterThat', 'answerFirst', 'skip'] as const

/**
 * This week's shortlist (PRD 6.8, #303): "Which three should I do this week?", answered by code from the jobs already
 * read, in groups with no score. Drawn live, so it changes as the person reads and answers. With nothing read yet, it
 * says where the shortlist comes from and offers Jobs.
 */
export function ShortlistCard({ msg, a }: { msg: Message; a: MessageActions }) {
  const verdictOf = (t: Target) => jobVerdict(t, a.fits.get(t.id), a.records, a.answers, a.direction, a.today)
  const list = shortlist({ targets: [...a.targets.values()], fits: a.fits, verdictOf })
  const openJobs = <Button onClick={() => a.onGo('#/targets')}>{REPLY_WORDS['open-jobs']}</Button>
  if (isEmpty(list))
    return (
      <Card kind={SHORTLIST} title={NOTHING_READ} actions={openJobs}>
        <p>{SHORTLIST_EMPTY}</p>
      </Card>
    )
  return (
    <Card
      kind={SHORTLIST}
      title={shortlistTitle(list.thisWeek.length)}
      reassure={SHORTLIST_NOTE}
      className="chat-shortlist"
      actions={openJobs}
      {...explainOf('shortlist')}
    >
      {GROUPS.map((g) => {
        const jobs = list[g]
        if (!jobs.length) return null
        return (
          <section key={g} className="chat-fit-part" aria-label={SHORTLIST_GROUPS[g]}>
            <h4>{SHORTLIST_GROUPS[g]}</h4>
            {g === 'skip' && <SkipLine employer={false} first={a.firstSkip === `${msg.id}:shortlist`} />}
            <Rows label={SHORTLIST_GROUPS[g]}>
              {jobs.map((t) => {
                const title = titleOf(t)
                const next = nextStepOf(t, verdictOf(t), a.fits.get(t.id) ?? null, {
                  contacts: a.contacts,
                  records: a.records,
                  today: a.today
                }).text
                return (
                  <Row
                    key={t.id}
                    label={title}
                    trailing={
                      <Button size="sm" aria-label={openJobIn(title)} onClick={() => a.onTalk(t.id)}>
                        {OPEN}
                      </Button>
                    }
                  >
                    <span className="chat-batch-line">
                      <strong>{NEXT_LEAD}</strong> {next}
                    </span>
                  </Row>
                )
              })}
            </Rows>
          </section>
        )
      })}
    </Card>
  )
}
