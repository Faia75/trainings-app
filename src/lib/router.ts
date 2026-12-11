import { useEffect, useState } from 'react'

// Minimaler Hash-Router (funktioniert auf GitHub Pages ohne Server-Konfiguration).
// Routen: #/kalender, #/klettern/finger, #/ausdauer, #/s/<id>, #/neu?date=..., #/train/<id>, #/einstellungen

export interface Route {
  parts: string[]
  query: URLSearchParams
}

const parse = (): Route => {
  const h = location.hash.replace(/^#\/?/, '')
  const [path, q] = h.split('?')
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q ?? '') }
}

export function useRoute() {
  const [r, setR] = useState(parse)
  useEffect(() => {
    const on = () => {
      setR(parse())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return r
}

export const go = (path: string) => {
  location.hash = '#/' + path.replace(/^\//, '')
}

export const back = (fallback = 'kalender') => {
  if (history.length > 1) history.back()
  else go(fallback)
}
