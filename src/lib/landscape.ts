import { useEffect, useState } from 'react'

// Breites Querformat (iPad quer): Trainings-Ansichten teilen sich dann in zwei Spalten auf.
export const LANDSCAPE_QUERY = '(orientation: landscape) and (min-width: 900px)'

/** Laptop und grosses iPad quer: Dort gibt es die Übersicht mit allen Diagrammen. */
export const WIDE_QUERY = '(min-width: 1200px)'

export const useLandscape = () => useMedia(LANDSCAPE_QUERY)
export const useWide = () => useMedia(WIDE_QUERY)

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
