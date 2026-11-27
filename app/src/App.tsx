import { useEffect, useMemo, useState } from 'react'
import { Gallery } from './ui/Gallery'
import { ToastHost } from './ui'
import { ProfileScreen } from './features/profile'
import { createRepo } from './model/repo'
import { getRuntime, type Runtime } from './runtime'

const route = () => (location.hash === '#/gallery' ? 'gallery' : location.hash === '#/profile' ? 'profile' : 'home')

function Profile() {
  const [rt, setRt] = useState<Runtime | null>(null)
  useEffect(() => { void getRuntime().then(setRt) }, [])
  const repo = useMemo(() => (rt ? createRepo(rt.store) : null), [rt])
  return rt && repo ? <ProfileScreen repo={repo} rt={rt} /> : null
}

export function App() {
  const [page, setPage] = useState(route)
  useEffect(() => {
    const onHash = () => setPage(route())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return (
    <>
      {page === 'gallery' ? <Gallery /> : page === 'profile' ? <Profile /> : <h1>CareerOS</h1>}
      <ToastHost />
    </>
  )
}
