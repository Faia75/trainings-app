import { useEffect, useMemo } from 'react'
import { typeInfo } from '../lib/categories'
import { addDays, today } from '../lib/dates'
import { mergeHealth } from '../lib/health'
import type { DayCheck } from '../lib/readiness'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import { dayVerdict, sportLights } from '../lib/verdict'

/** Urteil für heute, auf allen Seiten gleich. check: noch nicht gespeicherte Angaben von «Heute». */
export function VerdictCard({ check }: { check?: DayCheck }) {
  const { checks, health, sessions, config, ensureRange } = useStore()
  const t = today()
  useEffect(() => void ensureRange(addDays(t, -60), t), [ensureRange, t])
  const v = useMemo(() => {
    const c = check ?? checks[t] ?? {}
    return dayVerdict(t, c, mergeHealth(health, { ...checks, [t]: c }), sessions, config)
  }, [check, checks, health, sessions, config, t])
  return (
    <button className={`card verdict ${v.level ?? 'open'}`} aria-label={`Heute: ${v.title}. ${v.reasons.join('. ')}`} onClick={() => go('heute')} disabled={!!check}>
      <b>
        <i /> {v.title}
      </b>
      <span>{v.reasons.join(' · ')}</span>
    </button>
  )
}

const LIGHT = { green: 'geht', amber: 'mit Vorsicht', red: 'heute nicht', none: 'unbekannt' }
/** Ampel je Sportart, wenn nichts geplant ist. */
export function SportLights({ check }: { check: DayCheck }) {
  const { checks, sessions, config } = useStore()
  const rows = sportLights(today(), check, sessions, checks, config)
  if (!rows.length) return null
  return (
    <div className="card lights">
      <b>Was geht heute?</b>
      <ul>
        {rows.map((r) => (
          <li key={r.type}>
            <i className={r.color} role="img" aria-label={LIGHT[r.color]} />
            <span>
              {typeInfo(r.type).icon} {typeInfo(r.type).label}
            </span>
            <small>{r.text}</small>
          </li>
        ))}
      </ul>
      <small className="muted">Aus deinen Schmerzangaben der letzten acht Wochen. Besprich deine Schmerzgrenzen mit der Physio.</small>
    </div>
  )
}
