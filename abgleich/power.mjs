// Leistung geplanter Radeinheiten: FTP aus config.json, feste Watt und Bereiche (ohne Netz, darum testbar).
// Dieselben Regeln stehen in der App in src/lib/power.ts.

/** Gültige FTP an einem Datum: jüngster Eintrag aus config.ftp, der nicht später ist. undefined = keine. */
export function ftpOn(list, date) {
  return (list ?? []).filter((x) => x.date <= date && x.watts > 0).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.watts
}

/** [von, bis] mit zwei Zahlen über 0, sonst undefined. */
export const pair = (p) => (Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && n > 0) ? p : undefined)

/** Feste Watt je Wiederholung: Start plus Stufe. Ohne Stufe überall gleich, undefined = keine festen Watt. */
export function stepWatts(s) {
  if (!(s.watts > 0)) return undefined
  return Array.from({ length: s.reps ?? 1 }, (_, i) => s.watts + i * (s.addWatts ?? 0))
}
