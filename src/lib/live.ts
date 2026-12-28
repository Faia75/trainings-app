// Laufende Aufzeichnungen (Klettern, Campus, Kraft, Timer). Alles liegt in localStorage,
// damit ein Training weiterläuft, wenn man kurz in den Kalender wechselt oder die App neu lädt.
import { safeSet } from './idb'

const HANG_DRAFT = 'ta-hang-draft' // wie in FingerTrainer

/** Timer-Workouts (Hangboard/Crimpblock, Tindeq-Training, Routinen) teilen sich dieses Format. */
export type TimerKind = 'hang' | 'finger' | 'routine'
export interface LiveTimer {
  route: string // Hash-Pfad zum Fortsetzen, z.B. "hangtimer/<id>"
  title: string
  icon: string
  sub?: string // Kurzstatus für die Fortsetzen-Karte
  startedAt: number
  phase: 'run' | 'done'
  idx: number // aktueller Schritt
  endAt: number // Date.now()-Zeitpunkt, an dem der Schritt endet
  pausedLeft: number | null // Restsekunden, wenn pausiert
  draftId?: string // Hangboard-Routine ohne gespeicherte Einheit (HANG_DRAFT)
  data?: Record<string, unknown>
}

const TIMER_KEY: Record<TimerKind, string> = { hang: 'ta-live-hang', finger: 'ta-live-finger', routine: 'ta-live-routine' }
const EVENT = 'ta-live-change'

const read = <T,>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

/** Gespeicherter Timer, falls er zu dieser Ansicht (route) gehört. */
export function readTimer(kind: TimerKind, route: string): LiveTimer | null {
  const t = read<LiveTimer>(TIMER_KEY[kind])
  return t?.route === route ? t : null
}

export function writeTimer(kind: TimerKind, t: LiveTimer | null) {
  const prev = localStorage.getItem(TIMER_KEY[kind])
  if (t) safeSet(TIMER_KEY[kind], JSON.stringify(t))
  else localStorage.removeItem(TIMER_KEY[kind])
  // Nur bei Statuswechsel (neu/beendet) neu zeichnen lassen, nicht bei jedem Schritt
  if (!prev !== !t) liveChanged()
}

/**
 * Zustand beim Zurückkehren: lief der Timer weiter und ist der Schritt inzwischen vorbei,
 * geht es pausiert beim nächsten Schritt weiter (nichts wird im Hintergrund "abgespult").
 */
export function resumeState(t: Pick<LiveTimer, 'idx' | 'endAt' | 'pausedLeft'>, stepSec: (i: number) => number | undefined, forcePause = false) {
  if (t.pausedLeft !== null) return { idx: t.idx, endAt: t.endAt, pausedLeft: t.pausedLeft }
  const left = (t.endAt - Date.now()) / 1000
  if (left > 0) return forcePause ? { idx: t.idx, endAt: t.endAt, pausedLeft: left } : { idx: t.idx, endAt: t.endAt, pausedLeft: null }
  const next = stepSec(t.idx + 1)
  return next === undefined ? { idx: t.idx, endAt: Date.now(), pausedLeft: 0 } : { idx: t.idx + 1, endAt: Date.now() + next * 1000, pausedLeft: next }
}

export interface LiveEntry {
  key: string
  icon: string
  title: string
  sub: string
  route: string
  discard: () => void
}

const mins = (since: number) => `seit ${Math.max(1, Math.round((Date.now() - since) / 60000))} min`
const LABEL: Record<string, string> = { boulder: 'Bouldern', board: 'Boardtraining', rope: 'Seilklettern' }
const ICON: Record<string, string> = { boulder: '🧗', board: '🟩', rope: '🪢' }

/** Alle laufenden Aufzeichnungen, neueste zuerst. */
export function liveEntries(): LiveEntry[] {
  const out: (LiveEntry & { at: number })[] = []
  const climb = read<{ type: string; startedAt: number; problems: unknown[] }>('ta-live')
  if (climb)
    out.push({
      key: 'ta-live',
      at: climb.startedAt,
      icon: ICON[climb.type] ?? '🧗',
      title: `${LABEL[climb.type] ?? 'Klettern'} läuft`,
      sub: `${climb.problems.length} erfasst · ${mins(climb.startedAt)}`,
      route: 'tracker',
      discard: () => drop('ta-live'),
    })
  const campus = read<{ startedAt: number; routine?: { name: string; items: unknown[] }; item: number; entries: unknown[] }>('ta-live-campus')
  if (campus) {
    const r = campus.routine
    out.push({
      key: 'ta-live-campus',
      at: campus.startedAt,
      icon: '🪜',
      title: `Campus${r ? `: ${r.name}` : ''} läuft`,
      sub: [r ? `Übung ${Math.min(campus.item + 1, r.items.length)}/${r.items.length}` : '', `${campus.entries.length} Sätze`, mins(campus.startedAt)].filter(Boolean).join(' · '),
      route: 'campus',
      discard: () => drop('ta-live-campus'),
    })
  }
  const kraft = read<{ startedAt: number; title?: string; items: { sets: { done: boolean }[] }[] }>('ta-live-kraft')
  if (kraft) {
    const all = kraft.items.flatMap((i) => i.sets)
    out.push({
      key: 'ta-live-kraft',
      at: kraft.startedAt,
      icon: '🏋️',
      title: `${kraft.title ?? 'Krafttraining'} läuft`,
      sub: `${all.filter((s) => s.done).length}/${all.length} Sätze · ${mins(kraft.startedAt)}`,
      route: 'kraft',
      discard: () => drop('ta-live-kraft'),
    })
  }
  const mobil = read<{ startedAt: number; items: { sets: { done: boolean }[] }[] }>('ta-live-mobil')
  if (mobil) {
    const all = mobil.items.flatMap((i) => i.sets)
    out.push({
      key: 'ta-live-mobil',
      at: mobil.startedAt,
      icon: '🧘',
      title: 'Mobility frei läuft',
      sub: `${all.filter((s) => s.done).length}/${all.length} Durchgänge · ${mins(mobil.startedAt)}`,
      route: 'mobil',
      discard: () => drop('ta-live-mobil'),
    })
  }
  for (const kind of Object.keys(TIMER_KEY) as TimerKind[]) {
    const t = read<LiveTimer>(TIMER_KEY[kind])
    if (!t) continue
    out.push({
      key: TIMER_KEY[kind],
      at: t.startedAt,
      icon: t.icon,
      title: `${t.title} ${t.phase === 'done' ? '– noch nicht gespeichert' : 'läuft'}`,
      sub: [t.sub, t.phase === 'run' && t.pausedLeft !== null ? 'pausiert' : '', mins(t.startedAt)].filter(Boolean).join(' · '),
      route: t.route,
      discard: () => {
        if (t.draftId && read<{ id: string }>(HANG_DRAFT)?.id === t.draftId) localStorage.removeItem(HANG_DRAFT)
        drop(TIMER_KEY[kind])
      },
    })
  }
  return out.sort((a, b) => b.at - a.at)
}

function drop(key: string) {
  localStorage.removeItem(key)
  liveChanged()
}

/** Nach dem Speichern einer Aufzeichnung aufrufen, damit Navigation & Karten aktuell sind. */
export const liveChanged = () => window.dispatchEvent(new Event(EVENT))

export const anyLive = () => ['ta-live', 'ta-live-campus', 'ta-live-kraft', 'ta-live-mobil', ...Object.values(TIMER_KEY)].some((k) => localStorage.getItem(k))

/** Neu zeichnen, sobald eine Aufzeichnung startet oder endet. */
export function onLiveChange(fn: () => void) {
  window.addEventListener(EVENT, fn)
  window.addEventListener('storage', fn)
  return () => {
    window.removeEventListener(EVENT, fn)
    window.removeEventListener('storage', fn)
  }
}
