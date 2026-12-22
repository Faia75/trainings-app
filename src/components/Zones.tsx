import { fmtDuration } from '../lib/dates'
import { go } from '../lib/router'
import { ZONES, sumZones, zoneLimits, zoneRanges, zoneTimes } from '../lib/zones'
import type { AppConfig, Session } from '../lib/types'

const pct = (v: number, total: number) => (total ? Math.round((v / total) * 100) : 0)

/** Eine Zeile je Zone: Balken, Minuten und Anteil. */
export function ZoneRows({ min, ranges }: { min: number[]; ranges?: string[] }) {
  const total = min.reduce((a, b) => a + b, 0)
  const max = Math.max(...min, 1)
  return (
    <div className="zones" role="table" aria-label="Zeit pro Pulszone">
      {ZONES.map((z, i) => (
        <div key={z.key} className="zone-row" role="row" title={z.hint}>
          <span role="cell" className="zone-name">
            <b>{z.label}</b> {z.name}
            {ranges && <small>{ranges[i]}</small>}
          </span>
          <span role="cell" className="zone-track">
            <i style={{ width: `${(min[i] / max) * 100}%`, background: z.color }} />
          </span>
          <span role="cell" className="zone-val">
            {min[i] >= 0.5 ? fmtDuration(Math.round(min[i])) : '–'}
            <small>{pct(min[i], total)} %</small>
          </span>
        </div>
      ))}
    </div>
  )
}

/** Zonen einer Einheit. */
export function SessionZones({ s, config }: { s: Session; config: AppConfig }) {
  const z = zoneTimes(s, config)
  if (!z.total) return null
  const e = s.endurance!
  return (
    <section>
      <h3>Pulszonen</h3>
      <ZoneRows min={z.min} ranges={zoneRanges(zoneLimits(s.type, config))} />
      {z.from !== 'sec' && <p className="hint">{z.from === 'laps' ? 'Aus dem Puls pro Runde gerechnet' : 'Nur der Durchschnittspuls ist bekannt'}, die genaue Verteilung kommt mit dem nächsten Strava-Abgleich.</p>}
      {(e.hr20 || e.drift !== undefined) && (
        <div className="kv">
          {e.hr20 && (
            <span>
              Höchster 20-min-Puls <b>{e.hr20}</b>
            </span>
          )}
          {e.drift !== undefined && (
            <span>
              Entkopplung <b>{e.drift.toFixed(1).replace('.', ',')} %</b>
            </span>
          )}
        </div>
      )}
      {e.drift !== undefined && (
        <p className="hint">
          Entkopplung: so viel {s.type === 'ride' ? 'Leistung' : 'Tempo'} pro Herzschlag ging in der zweiten Hälfte verloren. Bei lockeren, gleichmässigen Einheiten sprechen unter 5 % für eine gute
          Grundlage. Hitze und wenig Trinken erhöhen den Wert.
        </p>
      )}
    </section>
  )
}

/** Verteilung über mehrere Einheiten mit Einordnung. */
export function ZoneCard({ list, config, label }: { list: Session[]; config: AppConfig; label: string }) {
  const z = sumZones(list, config)
  const low = z.total ? (z.min[0] + z.min[1]) / z.total : 0
  const mid = z.total ? z.min[2] / z.total : 0
  // Unter 3 Stunden sagt die Verteilung wenig aus
  const text =
    z.total < 180
      ? 'Für eine Einordnung braucht es mindestens 3 Stunden mit Puls.'
      : low >= 0.75
        ? 'Das passt: viel locker, wenig hart.'
        : mid >= 0.2
          ? 'Viel Zeit in Z3. Lockere Einheiten dürfen ruhiger sein, dann bleibt mehr Kraft für die harten.'
          : 'Wenig lockere Zeit. Mehr Z1–Z2 baut Grundlage auf und ermüdet kaum.'
  return (
    <div className="card">
      <span className="label">Zeit pro Pulszone ({label})</span>
      {z.total ? (
        <>
          <ZoneRows min={z.min} />
          <span className="sub">
            <b>{Math.round(low * 100)} % locker (Z1–Z2).</b> {text} Richtwert bei viel Ausdauer: rund 80 %.
          </span>
          <span className="sub">
            {z.exact > 0.995 ? 'Aus den Sekundenwerten gerechnet.' : `${Math.round(z.exact * 100)} % der Zeit sind sekundengenau, der Rest kommt aus Runden oder dem Durchschnittspuls.`}
            {z.missing >= 1 && ` Dazu ${fmtDuration(Math.round(z.missing))} ohne Puls.`}
          </span>
        </>
      ) : (
        <p className="muted">Keine Einheiten mit Puls in diesem Zeitraum.</p>
      )}
      <button className="btn small" onClick={() => go('einstellungen/ausdauer')}>
        Pulszonen anpassen ›
      </button>
    </div>
  )
}
