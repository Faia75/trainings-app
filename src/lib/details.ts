import { normHold } from './exerciseLog'
import { fmtDuration } from './dates'
import { rideOf, stepText } from './steps'
import type { AppConfig, Session } from './types'

/** Kurze Detailzeilen einer Einheit (Planung, Kalender-Detailansicht). */
export function sessionDetails(s: Session, config: AppConfig, opts?: { noMeta?: boolean }): string[] {
  const out: string[] = []
  for (const b of s.finger?.blocks ?? []) {
    const parts = [`${b.sets > 1 ? `${b.sets}× ` : ''}${b.reps}×${b.hangSec} s`]
    if (b.edgeMm) parts.push(`${b.edgeMm} mm`)
    if (b.grip && b.grip !== 'other') parts.push(b.grip)
    if (b.addedKg) parts.push(`${b.addedKg > 0 ? '+' : ''}${b.addedKg} kg`)
    if (b.targetKg) parts.push(`Ziel ${b.targetKg} kg`)
    if (b.restSec) parts.push(`${b.restSec} s Pause`)
    out.push(`${b.name}: ${parts.join(' · ')}`)
  }
  if (s.board) out.push(`${s.board.name}${s.board.angle ? ` ${s.board.angle}°` : ''}`)
  if (s.campus?.routine) out.push(`Campus: ${s.campus.routine}`)
  if (s.problems?.length) out.push(`${s.problems.length} Boulder · ${s.problems.filter((p) => p.sent).length} Tops`)
  if (s.steps?.length) out.push(s.steps.map((x) => stepText(x, rideOf(s, config))).join(' · '))
  const e = s.endurance
  if (e) {
    const p = [e.distanceKm && `${e.distanceKm.toFixed(1)} km`, e.elevationM && `${Math.round(e.elevationM)} hm`, e.avgHr && `Ø ${Math.round(e.avgHr)} bpm`, e.avgWatts && `Ø ${Math.round(e.avgWatts)} W`].filter(Boolean)
    if (p.length) out.push(p.join(' · '))
  }
  if (s.exercises?.length)
    out.push(s.exercises.map(normHold).map((x) => `${x.name}${x.sets ? ` ${x.sets}×${x.reps ?? ''}` : ''}${x.durationSec ? ` ${x.durationSec}s` : ''}${x.load ? ` (${x.load})` : ''}`).join(' · '))
  const meta = [fmtDuration(s.durationMin), s.intensity && { easy: 'locker', moderate: 'mittel', hard: 'hart' }[s.intensity], s.rpe && `RPE ${s.rpe}`].filter(Boolean)
  if (meta.length && !opts?.noMeta) out.push(meta.join(' · '))
  if (s.comment) out.push(`Notiz: ${s.comment.split('\n')[0]}`)
  if (s.notes) out.push(s.notes.split('\n')[0])
  return out
}

/** Sehr kurze Kennzahl fürs Kalenderkästchen: Distanz bei Ausdauer, sonst Dauer. */
export function shortMetric(s: Session): string {
  const km = s.endurance?.distanceKm
  if (km) return `${km >= 10 ? Math.round(km) : km.toFixed(1)} km`
  const m = s.durationMin
  if (!m) return ''
  return m >= 60 ? `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')} h` : `${m}′`
}
