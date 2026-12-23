import { useMemo } from 'react'
import { colorInfo, gymOf } from '../lib/climbing'
import { entriesOf, levelRows, MIN_STYLE, styleRows, trend, type StyleRow } from '../lib/climbStats'
import { addDays } from '../lib/dates'
import { recentLabel, recentRange, type Period } from '../lib/period'
import { useStore } from '../lib/store'
import type { ClimbType, Session } from '../lib/types'

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`

/** Fortschritt je Farbe bzw. Grad, Veränderung zum Zeitraum davor und Stärken nach Steilheit und Stil. */
export function ClimbProgress({ list, period, type }: { list: Session[]; period: Period; type: ClimbType }) {
  const { config } = useStore()
  // Eine Woche ist für Quoten zu kurz
  const rr = recentRange(period === 'week' ? 'month' : period)
  const all = useMemo(() => entriesOf(list), [list])
  const now = all.filter((e) => e.date >= rr.from && e.date <= rr.to)
  const before = all.filter((e) => e.date < rr.from && e.date >= addDays(rr.from, -rr.days))
  const rows = levelRows(now, config)
  if (!rows.length) return null
  const t = trend(now, before, config)
  const steep = styleRows(all, config, 'steepness')
  const tags = styleRows(all, config, 'tags')
  const gyms = new Set(rows.map((r) => r.gym).filter(Boolean))
  const rope = type === 'rope'
  return (
    <>
      <section>
        <h3>Fortschritt, {recentLabel(period === 'week' ? 'month' : period).toLowerCase()}</h3>
        <table className="results levels">
          <thead>
            <tr>
              <th>{rows.some((r) => r.color) ? 'Farbe' : 'Grad'}</th>
              <th>Geschafft</th>
              <th>{rope ? 'Onsight/Flash' : 'Flash'}</th>
              <th>Versuche bis Top</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  {r.color && <i className="lvl" style={{ background: colorInfo(r.color)?.hex }} />}
                  {r.label}
                  {gyms.size > 1 && r.gym && <span className="sub">{gymOf(config, r.gym).name}</span>}
                </td>
                <td>
                  {r.sent}/{r.n} <span className="muted">{pct(r.sent, r.n)}</span>
                </td>
                <td>{pct(r.flash, r.n)}</td>
                <td>{r.tries ? r.tries.toFixed(1) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint">
          {t
            ? `Bei gleicher Schwierigkeit schaffst du ${t.sent === 0 ? 'gleich viel wie' : t.sent > 0 ? `${t.sent} Prozentpunkte mehr als` : `${-t.sent} Prozentpunkte weniger als`} im gleich langen Zeitraum davor.`
            : 'Für einen Vergleich mit dem Zeitraum davor braucht es je Farbe oder Grad mindestens 3 Einträge in beiden Zeiträumen.'}
        </p>
      </section>
      <section>
        <h3>Stärken und Schwächen</h3>
        <StyleBars rows={steep} empty="Wähle beim Aufzeichnen die Steilheit, dann vergleicht die App sie hier." />
        {tags.length > 0 && <StyleBars rows={tags} />}
        <p className="hint">
          Verglichen mit deiner Quote bei gleicher Farbe oder gleichem Grad, über alle Einträge des letzten Jahres. Ab {MIN_STYLE} Einträgen pro Zeile.
        </p>
      </section>
    </>
  )
}

function StyleBars({ rows, empty }: { rows: StyleRow[]; empty?: string }) {
  if (!rows.length) return empty ? <p className="muted">{empty}</p> : null
  const max = Math.max(20, ...rows.filter((r) => r.n >= MIN_STYLE).map((r) => Math.abs(r.diff)))
  return (
    <div className="style-bars">
      {rows.map((r) =>
        r.n < MIN_STYLE ? (
          <div key={r.label} className="few">
            <span>{r.label}</span>
            <span className="muted">
              {r.n} von {MIN_STYLE} Einträgen
            </span>
          </div>
        ) : (
          <div key={r.label}>
            <span>{r.label}</span>
            <span className="style-bar" aria-hidden="true">
              <i className={r.diff < 0 ? 'neg' : ''} style={{ width: `${(Math.abs(r.diff) / max) * 50}%`, [r.diff < 0 ? 'right' : 'left']: '50%' }} />
            </span>
            <span>
              {signed(r.diff)} <span className="muted">({r.sent}%)</span>
            </span>
          </div>
        ),
      )}
    </div>
  )
}
