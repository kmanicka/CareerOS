import { PageHeader } from '../../ui'
import { NETWORK, NETWORK_SOON } from './copy'

/** The Network page. For now only its title and what it will hold; the page itself comes in a later phase. */
export function NetworkScreen() {
  return (
    <main className="page">
      <PageHeader title={NETWORK} lede={NETWORK_SOON} />
    </main>
  )
}
