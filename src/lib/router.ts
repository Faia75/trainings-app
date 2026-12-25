import { useEffect, useLayoutEffect, useState } from 'react'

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
    const on = () => setR(parse())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  // Nach dem Zeichnen: neue Seiten beginnen oben, «Zurück» landet an der gemerkten Stelle (siehe keepScroll)
  useLayoutEffect(() => {
    // Klammern nötig: scrollTo gibt in neuen Browsern ein Promise zurück, React hielte es für eine Aufräumfunktion
    window.scrollTo(0, (history.state as { y?: number } | null)?.y ?? 0)
  }, [r])
  return r
}

/** keepScroll: merkt sich, wie weit diese Seite gescrollt ist, damit «Zurück» wieder dort landet. */
export const go = (path: string, { keepScroll = false } = {}) => {
  if (keepScroll) history.replaceState({ y: window.scrollY }, '')
  location.hash = '#/' + path.replace(/^\//, '')
}

export const back = (fallback = 'kalender') => {
  if (history.length > 1) history.back()
  else go(fallback)
}
