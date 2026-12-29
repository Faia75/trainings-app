import { stepsMin, stepText } from '../lib/steps'
import { cleanSteps } from '../lib/power'
import type { WorkoutStep } from '../lib/types'
import { ZONES } from '../lib/zones'

const KIND = { warmup: 'Einfahren/Einlaufen', work: 'Belastung', cooldown: 'Ausfahren/Auslaufen' } as const
const START: WorkoutStep[] = [
  { kind: 'warmup', min: 15, zone: 2 },
  { kind: 'work', reps: 4, min: 8, zone: 4, restMin: 3 },
  { kind: 'cooldown', min: 10, zone: 1 },
]
/** Zwei Zahlenfelder von/bis. Ein leeres "bis" wird beim Speichern gleich "von" (cleanSteps). */
function PairInput({ label, v, onChange }: { label: string; v?: [number, number]; onChange: (v?: [number, number]) => void }) {
  return (
    <label>
      {label}
      <span className="row">
        <input type="number" inputMode="numeric" aria-label={`${label} von`} placeholder="von" value={v?.[0] || ''} onChange={(e) => onChange(e.target.value || v?.[1] ? [Number(e.target.value), v?.[1] ?? 0] : undefined)} />
        <input type="number" inputMode="numeric" aria-label={`${label} bis`} placeholder="bis" value={v?.[1] || ''} onChange={(e) => onChange(e.target.value || v?.[0] ? [v?.[0] ?? 0, Number(e.target.value)] : undefined)} />
      </span>
    </label>
  )
}

const num = (v: string) => (v === '' ? undefined : Number(v))

/** Ablauf einer Ausdauereinheit bearbeiten, z.B. 4 × 8 min Z4 mit 3 min Pause. */
export function StepsEditor({ steps, ride, onChange }: { ride?: { ftp?: number }; steps: WorkoutStep[]; onChange: (s: WorkoutStep[]) => void }) {
  const upd = (i: number, p: Partial<WorkoutStep>) => onChange(steps.map((s, j) => (j === i ? { ...s, ...p } : s)))
  const min = stepsMin(steps)
  if (!steps.length)
    return (
      <button className="btn small" onClick={() => onChange(START)}>
        + Ablauf mit Intervallen
      </button>
    )
  return (
    <section>
      <h3>Ablauf{min ? ` (${min} min)` : ''}</h3>
      {steps.map((s, i) => (
        <div key={i} className="card editor-block">
          <div className="row">
            <select aria-label="Art des Abschnitts" value={s.kind} onChange={(e) => upd(i, { kind: e.target.value as WorkoutStep['kind'] })}>
              {(Object.keys(KIND) as WorkoutStep['kind'][]).map((k) => (
                <option key={k} value={k}>
                  {KIND[k]}
                </option>
              ))}
            </select>
            <button className="icon" onClick={() => onChange(steps.filter((_, j) => j !== i))} aria-label="Abschnitt entfernen">
              ✕
            </button>
          </div>
          <div className="grid3">
            <label>
              Anzahl
              <input type="number" inputMode="numeric" min={1} value={s.reps ?? 1} onChange={(e) => upd(i, { reps: Number(e.target.value) || 1 })} />
            </label>
            <label>
              Minuten
              <input type="number" inputMode="decimal" step="0.5" value={s.min ?? ''} onChange={(e) => upd(i, { min: num(e.target.value), ...(e.target.value ? { km: undefined } : {}) })} />
            </label>
            <label>
              oder km
              <input type="number" inputMode="decimal" step="0.1" value={s.km ?? ''} onChange={(e) => upd(i, { km: num(e.target.value), ...(e.target.value ? { min: undefined } : {}) })} />
            </label>
            <label>
              Pulszone
              <select value={s.zone} onChange={(e) => upd(i, { zone: Number(e.target.value) })}>
                {ZONES.map((z, n) => (
                  <option key={z.key} value={n + 1}>
                    {z.label} {z.name}
                  </option>
                ))}
              </select>
            </label>
            {(s.reps ?? 1) > 1 && (
              <label>
                Pause min
                <input type="number" inputMode="decimal" step="0.5" value={s.restMin ?? ''} onChange={(e) => upd(i, { restMin: num(e.target.value) })} />
              </label>
            )}
          </div>
          {ride && (
            <details open={!!(s.pct || s.watts || s.rpm || s.restPct) || undefined}>
              <summary>Leistung</summary>
              <div className="step-power">
                <PairInput label="% der FTP" v={s.pct} onChange={(pct) => upd(i, { pct })} />
                {(s.reps ?? 1) > 1 && <PairInput label="Pause % der FTP" v={s.restPct} onChange={(restPct) => upd(i, { restPct })} />}
                <PairInput label="U/min" v={s.rpm} onChange={(rpm) => upd(i, { rpm })} />
                <label>
                  oder feste Watt
                  <input type="number" inputMode="numeric" value={s.watts ?? ''} onChange={(e) => upd(i, { watts: num(e.target.value) })} />
                </label>
                {!!s.watts && (s.reps ?? 1) > 1 && (
                  <label>
                    + Watt je Wiederholung
                    <input type="number" inputMode="numeric" value={s.addWatts ?? ''} onChange={(e) => upd(i, { addWatts: num(e.target.value) })} />
                  </label>
                )}
              </div>
              {s.pct && !s.watts && (
                <label className="check">
                  <input type="checkbox" checked={!!s.ramp} onChange={(e) => upd(i, { ramp: e.target.checked || undefined })} />
                  Rampe: gleichmässig von/bis
                </label>
              )}
              <p className="hint">{!ride.ftp && s.pct && !s.watts ? 'Ohne FTP (Einstellungen → FTP Rad) gilt die Pulszone.' : stepText(cleanSteps([s])[0], ride)}</p>
            </details>
          )}
        </div>
      ))}
      <div className="row">
        <button className="btn small" onClick={() => onChange([...steps, { kind: 'work', min: 5, zone: 3 }])}>
          + Abschnitt
        </button>
        <button className="btn small" onClick={() => onChange([])}>
          Ablauf entfernen
        </button>
      </div>
    </section>
  )
}
