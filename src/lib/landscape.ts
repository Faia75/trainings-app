import { useEffect, useState } from 'react'

// Breites Querformat (iPad quer): Trainings-Ansichten teilen sich dann in zwei Spalten auf.
export const LANDSCAPE_QUERY = '(orientation: landscape) and (min-width: 900px)'

/** Ab hier ist Platz für das volle Raster der Übersicht. */
const WIDE_QUERY = '(min-width: 1200px)'
/** iPads geben sich in Safari als Mac aus, haben aber einen Touchscreen. */
const IPAD = typeof navigator !== 'undefined' && (/iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))

export const useLandscape = () => useMedia(LANDSCAPE_QUERY)

/**
 * Übersicht mit allen Diagrammen: Am Laptop ist sie die Startseite mit vollem Raster (start),
 * am iPad quer ein zusätzlicher Reiter mit grösseren Karten zu zweit.
 */
export function useOverview(): { tab: boolean; start: boolean } {
  const wide = useMedia(WIDE_QUERY)
  const land = useMedia(LANDSCAPE_QUERY)
  return { tab: land || (wide && !IPAD), start: wide && !IPAD }
}

function useMedia(query: string) {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const fn = () => setOn(m.matches)
    m.addEventListener('change', fn)
    return () => m.removeEventListener('change', fn)
  }, [query])
  return on
}
