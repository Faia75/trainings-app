import { useEffect, useState } from 'react'

// Breites Querformat (iPad quer): Trainings-Ansichten teilen sich dann in zwei Spalten auf.
export const LANDSCAPE_QUERY = '(orientation: landscape) and (min-width: 900px)'

export function useLandscape() {
  const [on, setOn] = useState(() => typeof window !== 'undefined' && window.matchMedia(LANDSCAPE_QUERY).matches)
  useEffect(() => {
    const m = window.matchMedia(LANDSCAPE_QUERY)
    const fn = () => setOn(m.matches)
    m.addEventListener('change', fn)
    return () => m.removeEventListener('change', fn)
  }, [])
  return on
}
