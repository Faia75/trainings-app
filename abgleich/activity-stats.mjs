// Verdichtet die Sekundenwerte einer Strava-Aktivität auf wenige Kennzahlen für die App.
// Reine Rechenfunktionen ohne Netzwerk, getestet in scripts/activity-stats.test.mjs.

/** Version der Auswertung je Sportart. Erhöhen, wenn die Aktivitäten neu gerechnet werden sollen. */
const DOWN_TYPES = new Set(['run', 'hike', 'skitour', 'piste', 'xcski'])
export const statsVersion = (type) => (type === 'run' ? 3 : DOWN_TYPES.has(type) ? 2 : 1)

const GAP = 30 // längere Lücken zwischen zwei Messpunkten sind Pausen (Auto-Pause) und zählen nicht
const POWER_SEC = [5, 60, 300, 1200, 3600]
const RUN_M = [1000, 5000, 10000]
const CLIMB_SEC = [1800, 3600]
const CLIMB_TYPES = new Set(['skitour', 'hike'])
// Bei Bergtagen, Klettern und Kraft gehören Standzeiten dazu, sonst zählt nur die Bewegungszeit
const COUNT_ALL = new Set(['skitour', 'hike', 'rope', 'boulder', 'strength', 'mobility'])
const MAX_RUN_SPEED = 9 // m/s, schneller ist ein GPS-Sprung
const LIFT_RATE = 2400 // hm/h über 5 min, schneller ist eine Bahn oder ein Auto

const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d

/** Sekunden je Pulsschlag-Wert als kurzer Text "von:sek,sek,…", z.B. "92:4,10,0,31". */
export function hrHistogram(time, hr, moving) {
  const sec = new Map()
  for (let i = 1; i < time.length; i++) {
    const dt = time[i] - time[i - 1]
    if (dt <= 0 || dt > GAP || !(hr[i] > 30) || (moving && !moving[i])) continue
    const b = Math.round(hr[i])
    sec.set(b, (sec.get(b) ?? 0) + dt)
  }
  if (!sec.size) return undefined
  const lo = Math.min(...sec.keys())
  const hi = Math.max(...sec.keys())
  return `${lo}:${Array.from({ length: hi - lo + 1 }, (_, k) => sec.get(lo + k) ?? 0).join(',')}`
}

/** Werte auf 1 Hz. Pausen: mit fill aufgefüllt oder (ohne fill) herausgeschnitten. */
function perSecond(time, val, fill) {
  const out = []
  for (let i = 1; i < time.length; i++) {
    const dt = time[i] - time[i - 1]
    if (dt <= 0) continue
    const pause = dt > GAP
    if (pause && fill === undefined) continue
    for (let k = 0; k < dt; k++) out.push(pause ? fill : (val[i] ?? 0))
  }
  return out
}

/** Höchster Durchschnitt über n Sekunden. */
function bestMean(v, n) {
  if (v.length < n) return undefined
  let sum = 0
  let best = -Infinity
  for (let i = 0; i < v.length; i++) {
    sum += v[i]
    if (i >= n) sum -= v[i - n]
    if (i >= n - 1) best = Math.max(best, sum / n)
  }
  return best
}

/**
 * Distanz ohne GPS-Sprünge. Ein zu schneller Schritt zählt 0 m, ausser das GPS holt damit einen Rückstand auf:
 * Dann passt das Tempo über die Minute rundherum zum ganzen Lauf, und die Strecke wird auf die 30 s davor verteilt.
 */
function cleanDistance(time, raw) {
  const n = raw.length
  const avg = (raw[n - 1] - raw[0]) / Math.max(1, time[n - 1] - time[0])
  const src = [...raw]
  const drop = new Set()
  for (let i = 1; i < n; i++) {
    if (raw[i] - raw[i - 1] <= (time[i] - time[i - 1]) * MAX_RUN_SPEED) continue
    let a = i - 1
    let b = i
    while (a > 0 && time[i] - time[a] < 30) a--
    while (b < n - 1 && time[b] - time[i] < 30) b++
    if ((raw[b] - raw[a]) / (time[b] - time[a]) > avg * 1.35) {
      drop.add(i)
      continue
    }
    for (let k = a + 1; k < i; k++) src[k] = raw[a] + ((raw[i] - raw[a]) * (time[k] - time[a])) / (time[i] - time[a])
  }
  let sum = 0
  return src.map((d, i) => {
    if (i && !drop.has(i)) sum += Math.max(0, d - src[i - 1])
    return sum
  })
}

/** Schnellste Zeit über eine Strecke in Metern (verstrichene Zeit). */
function fastest(time, dist, meters) {
  let best
  for (let i = 0, j = 0; j < time.length; j++) {
    while (i < j && dist[j] - dist[i + 1] >= meters) i++
    const d = dist[j] - dist[i]
    if (d < meters) continue
    const sec = ((time[j] - time[i]) * meters) / d
    if (best === undefined || sec < best) best = sec
  }
  return best
}

/** Grösster Höhengewinn (Endhöhe minus tiefster Punkt davor) innerhalb von n Sekunden. */
function bestClimb(time, alt, n) {
  if (time[time.length - 1] - time[0] < n) return undefined
  let best = 0
  const low = [] // Kandidaten für den tiefsten Punkt im Fenster, Höhe aufsteigend
  for (let j = 0; j < time.length; j++) {
    while (low.length && alt[low[low.length - 1]] >= alt[j]) low.pop()
    low.push(j)
    while (time[j] - time[low[0]] > n) low.shift()
    best = Math.max(best, alt[j] - alt[low[0]])
  }
  return best
}

/** Abfahrts- bzw. Abstiegsmeter. Schwankungen unter 5 m sind Messrauschen und zählen nicht. */
export function descent(alt) {
  let ref = alt[0]
  let sum = 0
  for (const a of alt) {
    if (!Number.isFinite(a) || Math.abs(a - ref) < 5) continue
    if (a < ref) sum += ref - a
    ref = a
  }
  return Math.round(sum)
}

/**
 * Entkopplung in %: wie viel Tempo bzw. Watt pro Herzschlag die zweite Hälfte gegenüber der ersten verliert.
 * Die ersten 10 Minuten zählen nicht, weil der Puls dort erst hochläuft. Nur bei gleichmässiger Leistung aussagekräftig,
 * darum kein Wert, wenn sich Tempo bzw. Watt der beiden Hälften um mehr als 10 % unterscheiden (Berge, Endspurt).
 */
function drift(time, out, hr, moving) {
  const rows = []
  for (let i = 1; i < time.length; i++) {
    const dt = time[i] - time[i - 1]
    if (dt > 0 && dt <= GAP && hr[i] > 30 && (!moving || moving[i])) rows.push({ dt, out: out[i] ?? 0, hr: hr[i] })
  }
  const total = rows.reduce((a, r) => a + r.dt, 0)
  const mid = 600 + (total - 600) / 2
  const half = [{ sec: 0, out: 0, hr: 0 }, { sec: 0, out: 0, hr: 0 }]
  let t = 0
  for (const r of rows) {
    t += r.dt
    if (t < 600) continue
    const h = half[t < mid ? 0 : 1]
    h.sec += r.dt
    h.out += r.out * r.dt
    h.hr += r.hr * r.dt
  }
  const [a, b] = half.map((h) => h.out / h.hr)
  const change = half[1].out / half[1].sec / (half[0].out / half[0].sec) - 1
  return { total, pct: Math.abs(change) <= 0.1 ? (1 - b / a) * 100 : undefined }
}

/**
 * Kennzahlen aus den Messreihen (streams: { time, heartrate, watts, distance, altitude, moving }, je ein Array).
 * act: { type, sportType, deviceWatts, distanceKm, elevationM }
 */
export function activityStats(streams, act) {
  const { time, heartrate: hr, altitude: alt, moving } = streams
  const out = { statsV: statsVersion(act.type) }
  if (!time || time.length < 2) return out
  const dist = streams.distance && act.type === 'run' ? cleanDistance(time, streams.distance) : streams.distance
  // Ohne Leistungsmesser schätzt Strava die Watt, das taugt nicht für Bestwerte
  const watts = act.deviceWatts ? streams.watts : undefined

  if (hr) {
    out.hrSec = hrHistogram(time, hr, COUNT_ALL.has(act.type) ? undefined : moving)
    const best = bestMean(perSecond(time, hr), 1200)
    if (best) out.hr20 = Math.round(best)
  }
  if (watts) {
    const w = perSecond(time, watts, 0)
    const p = POWER_SEC.map((n) => [n, bestMean(w, n)]).filter(([, v]) => v > 0)
    if (p.length) out.bestW = Object.fromEntries(p.map(([n, v]) => [n, Math.round(v)]))
  }
  if (act.type === 'run' && dist) {
    const r = RUN_M.map((m) => [m, fastest(time, dist, m)]).filter(([, v]) => v)
    if (r.length) out.bestRun = Object.fromEntries(r.map(([m, v]) => [m, Math.round(v)]))
  }
  if (CLIMB_TYPES.has(act.type) && alt && act.sportType !== 'AlpineSki') {
    const lift = (bestClimb(time, alt, 300) ?? 0) * 12 > LIFT_RATE
    const c = lift ? [] : CLIMB_SEC.map((n) => [n, bestClimb(time, alt, n)]).filter(([, v]) => v >= 50)
    if (c.length) out.bestClimb = Object.fromEntries(c.map(([n, v]) => [n, Math.round(v)]))
  }
  if (DOWN_TYPES.has(act.type) && alt?.length) out.downM = descent(alt)
  if (hr) {
    // Nur wo Tempo oder Watt vergleichbar sind: flache Läufe ab 40 min, Velo mit Leistungsmesser ab 60 min
    const flat = act.type === 'run' && dist && (act.elevationM ?? 0) / Math.max(1, act.distanceKm ?? 0) < 12
    if (flat || watts) {
      const v = watts ?? dist.map((d, i) => (i && time[i] > time[i - 1] ? (d - dist[i - 1]) / (time[i] - time[i - 1]) : 0))
      const d = drift(time, v, hr, moving)
      if (d.pct !== undefined && d.total >= (watts ? 3600 : 2400)) out.drift = round(d.pct, 1)
    }
  }
  return JSON.parse(JSON.stringify(out)) // undefined weglassen
}
