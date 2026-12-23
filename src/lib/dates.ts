// Datums-Helfer. Alle Daten als lokale "YYYY-MM-DD"-Strings, Woche beginnt am Montag.

export const pad = (n: number) => String(n).padStart(2, '0')

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const fromISO = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const today = () => toISO(new Date())

export const monthKey = (iso: string) => iso.slice(0, 7)

export const addDays = (iso: string, n: number) => {
  const d = fromISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** Montag der Woche, in der iso liegt. */
export const weekStart = (iso: string) => {
  const d = fromISO(iso)
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow)
  return toISO(d)
}

/** Alle Monate (YYYY-MM) zwischen zwei ISO-Daten, inklusive. */
export const monthsBetween = (from: string, to: string) => {
  const out: string[] = []
  let m = monthKey(from)
  const end = monthKey(to)
  while (m <= end) {
    out.push(m)
    m = addMonths(m, 1)
  }
  return out
}

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
export const WEEKDAYS = WD

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']

export const monthLabel = (month: string) => {
  const [y, m] = month.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

export const dayLabel = (iso: string) => {
  const d = fromISO(iso)
  return `${WD[(d.getDay() + 6) % 7]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`
}

export const shortDate = (iso: string) => {
  const d = fromISO(iso)
  return `${d.getDate()}.${d.getMonth() + 1}.`
}

export const fmtDuration = (min?: number) => {
  if (!min) return ''
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? `${h} h ${m ? pad(m) : ''}`.trim() : `${m} min`
}

export const fmtSec = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}` : `${Math.round(s)} s`)
/** Uhrzeit HH:MM eines Zeitpunkts (ms). */
export const clockOf = (ms: number) => {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
