import { STATUS_LABEL, isInterval, sessionColor, typeInfo } from '../lib/categories'
import { dayLabel, fmtDuration } from '../lib/dates'
import { go } from '../lib/router'
import { Bolt } from './Bolt'
import type { Section, Session } from '../lib/types'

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
          {t.icon} {s.title}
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
