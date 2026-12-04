import { PageHeader } from '../../ui'
import { LEARN, LEARN_SOON } from './copy'

/** The Learn page. For now only its title and what it will hold; the page itself comes in a later phase. */
export function LearnScreen() {
  return (
    <main className="page">
      <PageHeader title={LEARN} lede={LEARN_SOON} />
    </main>
  )
}
