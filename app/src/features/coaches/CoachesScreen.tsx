import { PageHeader } from '../../ui'
import { COACHES, COACHES_SOON } from './copy'

/** The Coaches page. For now only its title and what it will hold; the page itself comes in a later phase. */
export function CoachesScreen() {
  return (
    <main className="page">
      <PageHeader title={COACHES} lede={COACHES_SOON} />
    </main>
  )
}
