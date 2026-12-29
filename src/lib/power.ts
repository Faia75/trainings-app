// Leistung geplanter Radeinheiten: gültige FTP und Watt aus Prozent.
// Dieselben Regeln stehen im Daten-Repo in scripts/power.mjs (Kalender und intervals.icu).
import { today } from './dates'
import type { AppConfig, FtpEntry, Session, WorkoutStep } from './types'

/** Gültige FTP an einem Datum: jüngster Eintrag, der nicht später ist. undefined = keine. */
export function ftpOn(list: FtpEntry[] | undefined, date: string): number | undefined {
  return (list ?? [])
    .filter((x) => x.date <= date && x.watts > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1)?.watts
}

/** FTP für eine Einheit: bei vergangenen die von damals, sonst die von heute. */
export const sessionFtp = (s: Pick<Session, 'date'>, cfg: AppConfig) => ftpOn(cfg.ftp, s.date < today() ? s.date : today())

/** [von, bis] mit zwei Zahlen über 0, sonst undefined. */
export const pair = (p: unknown): [number, number] | undefined =>
  Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && n > 0) ? (p as [number, number]) : undefined

/** Halb ausgefüllte Leistungsfelder aus dem Formular aufräumen: Ohne "bis" gilt der Wert von "von". */
export function cleanSteps(l: WorkoutStep[]): WorkoutStep[] {
  const fix = (p?: [number, number]) => pair(p && [p[0], p[1] || p[0]])
  return l.map((s) => {
    const n = { ...s, pct: fix(s.pct), restPct: fix(s.restPct), rpm: fix(s.rpm) }
    if (!n.pct) delete n.ramp
    if (!n.watts) delete n.addWatts
    for (const k of Object.keys(n) as (keyof WorkoutStep)[]) if (n[k] === undefined) delete n[k]
    return n
  })
}
