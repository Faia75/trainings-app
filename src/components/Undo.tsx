import { useEffect, useRef, useState } from 'react'

const SHOW_MS = 5000

/** Leiste «… entfernt · Rückgängig», 5 Sekunden lang. */
export function useUndo(): { offer: (text: string, back: () => void) => void; bar: React.ReactNode } {
  const [cur, setCur] = useState<{ text: string } | null>(null)
  const back = useRef(() => {})
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const offer = (text: string, fn: () => void) => {
    back.current = fn
    setCur({ text })
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCur(null), SHOW_MS)
  }
  const bar = cur && (
    <div className="toast undo-bar" role="status">
      <span>{cur.text}</span>
      <button onClick={() => (clearTimeout(timer.current), setCur(null), back.current())}>Rückgängig</button>
    </div>
  )
  return { offer, bar }
}
