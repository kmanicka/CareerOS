import { useEffect, useState } from 'react'
import { Gallery } from './ui/Gallery'
import { ToastHost } from './ui'

const isGallery = () => location.hash === '#/gallery'

export function App() {
  const [gallery, setGallery] = useState(isGallery)
  useEffect(() => {
    const onHash = () => setGallery(isGallery())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return (
    <>
      {gallery ? <Gallery /> : <h1>CareerOS</h1>}
      <ToastHost />
    </>
  )
}
