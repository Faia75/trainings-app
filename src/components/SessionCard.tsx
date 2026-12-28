import { TypeIcon } from './Icon'
import { useState } from 'react'
import { STATUS_LABEL, isInterval, sessionColor, typeInfo } from '../lib/categories'
import { dayLabel, fmtDuration } from '../lib/dates'
import { go } from '../lib/router'
import { Bolt } from './Bolt'
import type { Section, Session } from '../lib/types'

const SHORT = 5

/** Liste von Einheiten: zuerst die neusten 5, der Rest auf Wunsch. */
export function SessionList({ list, max = 100 }: { list: Session[]; max?: number }) {
  const [all, setAll] = useState(false)
  const shown = list.slice(0, all ? max : SHORT)
  return (
    <>
      {shown.map((s) => (
        <SessionCard key={s.id} s={s} showDate />
      ))}
      {list.length > SHORT && (
        <button className="btn small" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Weniger zeigen' : list.length > max ? `Die letzten ${max} zeigen` : `Alle ${list.length} zeigen`}
        </button>
      )}
    </>
  )
}

export function SessionCard({ s, showDate, mode, details }: { s: Session; showDate?: boolean; mode?: 'all' | Section; details?: string[] }) {
  const t = typeInfo(s.type)
  const iv = mode !== 'all' && isInterval(s)
  const e = s.endurance
  const sub: string[] = []
  if (showDate) sub.push(dayLabel(s.date))
  sub.push(iv ? `${t.label} · Intervall` : t.label)
  if (s.durationMin) sub.push(fmtDuration(s.durationMin))
  if (e?.distanceKm) sub.push(`${e.distanceKm.toFixed(1)} km`)
  if (e?.elevationM) sub.push(`${Math.round(e.elevationM)} hm`)
  if (s.rpe) sub.push(`RPE ${s.rpe}`)
  return (
    <button className={`card session ${s.status}`} onClick={() => go(`s/${encodeURIComponent(s.id)}`)}>
      <span className="bar" style={{ background: sessionColor(s, mode) }} />
      <span className="body">
        <span className="title">
          <TypeIcon type={s.type} /> {s.title}
          {iv && <Bolt />}
        </span>
        <span className="sub">{sub.join(' · ')}</span>
        {details?.map((d, i) => (
          <span key={i} className="sub det">
            {d}
          </span>
        ))}
      </span>
      {s.status !== 'done' && <span className={`badge ${s.status}`}>{STATUS_LABEL[s.status]}</span>}
    </button>
  )
}
