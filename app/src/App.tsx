import { useEffect, useMemo, useState } from 'react'
import { Gallery } from './ui/Gallery'
import { ToastHost } from './ui'
import { ProfileScreen } from './features/profile'
import { TargetScreen } from './features/fit'
import { TargetsScreen } from './features/targets'
import { createRepo } from './model/repo'
import { getRuntime, type Runtime } from './runtime'

const route = () => (location.hash === '#/gallery' ? 'gallery' : location.hash === '#/profile' ? 'profile' : location.hash === '#/targets' ? 'targets' : /^#\/targets\/[^/]+$/.test(location.hash) ? location.hash : 'home')

function Screen({ of: Which }: { of: typeof ProfileScreen | typeof TargetsScreen }) {
  const [rt, setRt] = useState<Runtime | null>(null)
  useEffect(() => { void getRuntime().then(setRt) }, [])
  const repo = useMemo(() => (rt ? createRepo(rt.store) : null), [rt])
  return rt && repo ? <Which repo={repo} rt={rt} /> : null
}

function FitRoute({ id }: { id: string }) {
  const [rt, setRt] = useState<Runtime | null>(null)
  useEffect(() => { void getRuntime().then(setRt) }, [])
  const repo = useMemo(() => (rt ? createRepo(rt.store) : null), [rt])
  return rt && repo ? <TargetScreen key={id} repo={repo} rt={rt} targetId={id} /> : null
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
      {page === 'gallery' ? <Gallery /> : page === 'profile' ? <Screen of={ProfileScreen} /> : page === 'targets' ? <Screen of={TargetsScreen} /> : page.startsWith('#/targets/') ? <FitRoute id={decodeURIComponent(page.slice('#/targets/'.length))} /> : <h1>CareerOS</h1>}
      <ToastHost />
    </>
  )
}
