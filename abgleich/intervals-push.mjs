// Gleicht die geplanten Einheiten mit dem Kalender von intervals.icu ab (Netz kommt als api herein, darum testbar).
import { createHash } from 'node:crypto'
import { toEvent } from './intervals-workout.mjs'

export const AHEAD = 13 // Tage voraus
export const KEEP = 28 // so lange bleiben Termine bekannt, damit auch Verpasstes noch verschoben werden kann

export const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
export const fail = async (what, r) => new Error(`${what}: ${r.status} ${(await r.text()).slice(0, 300)}`)
// Prozent-Einheiten tragen die FTP im Hash: Bei neuer FTP gehen sie nochmals hinaus, damit intervals.icu die Watt neu rechnet
const hashOf = (ev, ftp) => createHash('sha1').update(JSON.stringify(ev) + (/\d%/.test(ev.description) ? `|${ftp}` : '')).digest('hex')

/**
 * Was mit den Einheiten geschehen soll: want = Termin muss genau so stehen, gone = Termin muss weg.
 * Alles andere bleibt, wie es ist: Erledigtes und Verpasstes (geplant, aber der Tag ist vorbei).
 */
export function planSync(sessions, pushed, today, ftp) {
  const want = new Map()
  const gone = []
  const byId = new Map(sessions.map((s) => [s.id, s]))
  for (const s of byId.values()) {
    if (s.status !== 'planned' || s.date < today || s.date > addDays(today, AHEAD)) continue
    const ev = toEvent(s, ftp)
    if (ev) want.set(s.id, ev)
  }
  for (const [id, p] of Object.entries(pushed)) {
    if (want.has(id)) continue
    const s = byId.get(id)
    const rests = s && (s.status === 'done' || (s.status === 'planned' && s.date < today))
    if (!rests) gone.push(id)
    // Vorgezogen und erledigt oder auf einen vergangenen Tag gelegt: der Termin wandert mit
    else if (s.date < p.date) {
      const ev = toEvent(s, ftp)
      if (ev) want.set(id, ev)
    }
  }
  return { want, gone }
}

/**
 * Führt den Abgleich aus. pushed (Einheit -> Termin) wird dabei verändert, store() nach jedem Schritt aufgerufen.
 * Ein Fehler bei einer Einheit hält die anderen nicht auf, der nächste Lauf versucht es erneut.
 */
export async function syncWorkouts({ api, sessions, pushed, today, store, ftp }) {
  const { want, gone } = planSync(sessions, pushed, today, ftp)
  const errors = []
  let changed = 0

  // Neues und Wegfallendes zuerst mit dem Kalender vergleichen
  const fresh = [...want.keys()].filter((id) => !pushed[id])
  const paired = new Set() // Termine, denen intervals.icu schon eine Aktivität zugeordnet hat
  if (fresh.length || gone.length) {
    const r = await api('GET', `/events?oldest=${addDays(today, -KEEP)}&newest=${addDays(today, 2 * KEEP)}&category=WORKOUT`)
    if (!r.ok) throw await fail('Termine lesen', r)
    const events = await r.json()
    for (const e of events) if (e.paired_activity_id) paired.add(e.id)
    // Ging intervals-pushed.json bei einem Abbruch nicht zurück ins Repo, steht der Termin schon dort: über external_id wiederfinden
    const known = new Map(events.filter((e) => e.external_id).map((e) => [e.external_id, e]))
    for (const id of fresh) {
      const e = known.get(`ta-${id}`)
      if (e) pushed[id] = { eventId: e.id, hash: '', date: String(e.start_date_local).slice(0, 10) }
    }
    store()
  }

  const attempt = async (fn) => {
    try {
      await fn()
    } catch (e) {
      errors.push(String(e?.message ?? e))
    }
  }

  for (const [id, ev] of want)
    await attempt(async () => {
      const hash = hashOf(ev, ftp)
      const old = pushed[id]
      if (old?.hash === hash) return
      let r = old && (await api('PUT', `/events/${old.eventId}`, ev))
      if (!r || r.status === 404) r = await api('POST', '/events', ev)
      if (!r.ok) throw await fail(`Workout ${ev.name}`, r)
      pushed[id] = { eventId: (await r.json()).id ?? old?.eventId, hash, date: ev.start_date_local.slice(0, 10) }
      store()
      changed++
    })

  for (const id of gone)
    await attempt(async () => {
      // Schon mit einer Aktivität verbunden: das Training ist gemacht, der Termin bleibt
      if (!paired.has(pushed[id].eventId)) {
        const r = await api('DELETE', `/events/${pushed[id].eventId}`)
        if (!r.ok && r.status !== 404) throw await fail('Workout löschen', r)
        changed++
      }
      delete pushed[id]
      store()
    })

  for (const [id, p] of Object.entries(pushed)) if (p.date < addDays(today, -KEEP)) delete pushed[id]
  store()
  return { planned: [...want.values()].filter((ev) => ev.start_date_local.slice(0, 10) >= today).length, changed, errors }
}
