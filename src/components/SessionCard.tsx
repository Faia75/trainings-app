import { STATUS_LABEL, typeInfo } from '../lib/categories'
import { dayLabel, fmtDuration } from '../lib/dates'
import { go } from '../lib/router'
import type { Session } from '../lib/types'

export function SessionCard({ s, showDate }: { s: Session; showDate?: boolean }) {
  const t = typeInfo(s.type)
  const e = s.endurance
  const sub: string[] = []
  if (showDate) sub.push(dayLabel(s.date))
  sub.push(t.label)
  if (s.durationMin) sub.push(fmtDuration(s.durationMin))
  if (e?.distanceKm) sub.push(`${e.distanceKm.toFixed(1)} km`)
  if (e?.elevationM) sub.push(`${Math.round(e.elevationM)} hm`)
  if (s.rpe) sub.push(`RPE ${s.rpe}`)
  return (
    <button className={`card session ${s.status}`} onClick={() => go(`s/${encodeURIComponent(s.id)}`)}>
      <span className="bar" style={{ background: t.color }} />
      <span className="body">
        <span className="title">
          {t.icon} {s.title}
        </span>
        <span className="sub">{sub.join(' · ')}</span>
      </span>
      {s.status !== 'done' && <span className={`badge ${s.status}`}>{STATUS_LABEL[s.status]}</span>}
    </button>
  )
}
