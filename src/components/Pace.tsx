import { useEffect, useRef, useState } from 'react'
import { beatAt, beatShort } from '../lib/planText'
import { beep, say, unlockSound } from '../lib/sound'
import type { Beat } from '../lib/types'

const LEAD = 3

/** Takt für einen Satz: Kommando gross, Ton bei jedem Wechsel. Halteübungen sind ein Takt mit einem Schlag. */
export function Pace({ rhythm, rounds, label }: { rhythm: Beat[]; rounds: number; label: string }) {
  const [startAt, setStartAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const heard = useRef(-1)
  useEffect(() => {
    if (startAt === null) return
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [startAt])
  const elapsed = startAt === null ? 0 : (now - startAt) / 1000 - LEAD
  const total = rhythm.reduce((a, b) => a + b.sec, 0) * rounds
  const at = beatAt(rhythm, Math.max(0, elapsed))
  useEffect(() => {
    if (startAt === null || elapsed < 0) return
    if (elapsed >= total) {
      beep(440, 400)
      setStartAt(null)
    } else if (heard.current !== at.n) {
      heard.current = at.n
      beep(at.i ? 660 : 990, 150)
      if (rhythm.length > 1) say(beatShort(rhythm[at.i]))
    }
  })
  if (startAt === null)
    return (
      <button className="btn" onClick={() => (unlockSound(), (heard.current = -1), setNow(Date.now()), setStartAt(Date.now()))}>
        ▶ {label}
      </button>
    )
  return (
    <button className="btn pace" onClick={() => setStartAt(null)} aria-label="Takt anhalten">
      <b>{elapsed < 0 ? 'Bereit' : rhythm[at.i].text}</b>
      <span>{elapsed < 0 ? Math.ceil(-elapsed) : Math.ceil(at.left)}</span>
      {rounds > 1 && elapsed >= 0 && <small>{Math.floor(at.n / rhythm.length) + 1}/{rounds}</small>}
    </button>
  )
}
