import { useState } from 'react'
import { MONTHS_SHORT, today } from '../lib/dates'
import { DEFAULT_PHASES, inPhase } from '../lib/goals'
import { safeSet } from '../lib/idb'
import { newId, useStore } from '../lib/store'
import type { YearPhase } from '../lib/types'

const COLORS = ['#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb923c']
const OPEN_KEY = 'ta-year-open'

/** Grobe Phasen übers Jahr: Orientierung für die Blöcke, kein Trainingsplan. */
export function YearPlan() {
  const { config, saveConfig } = useStore()
  const [open, setOpenRaw] = useState(() => localStorage.getItem(OPEN_KEY) === '1')
  const setOpen = (v: boolean) => {
    safeSet(OPEN_KEY, v ? '1' : '0')
    setOpenRaw(v)
  }
  const [draft, setDraft] = useState<YearPhase[] | null>(null)
  const [busy, setBusy] = useState(false)
  const phases = draft ?? config.phases ?? DEFAULT_PHASES
  const month = Number(today().slice(5, 7))
  const now = phases.find((p) => inPhase(p, month))
  const color = (p?: YearPhase) => (p ? COLORS[phases.indexOf(p) % COLORS.length] : 'var(--card2)')
  const targets = (config.goals ?? []).filter((g) => g.target && !g.achieved && !g.paused)
  const upd = (i: number, p: Partial<YearPhase>) => setDraft(phases.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const submit = async () => {
    setBusy(true)
    try {
      await saveConfig({ ...config, phases: phases.filter((p) => p.name.trim()) })
      setDraft(null)
    } finally {
      setBusy(false)
    }
  }
  const select = (label: string, value: number, onChange: (n: number) => void) => (
    <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {MONTHS_SHORT.map((m, i) => (
        <option key={m} value={i + 1}>
          {m}
        </option>
      ))}
    </select>
  )
  return (
    <div className="card year-plan">
      <button className="goals-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="goals-caret">{open ? '▾' : '▸'}</span>
        <b>🗓 Jahr</b>
        <span className="muted small">{now ? `jetzt ${now.name}: ${now.focus}` : 'keine Phase für diesen Monat'}</span>
      </button>
      {open && (
        <>
          <div className="year-strip">
            {MONTHS_SHORT.map((m, i) => {
              const p = phases.find((x) => inPhase(x, i + 1))
              return (
                <span key={m} className={i + 1 === month ? 'now' : ''}>
                  <i style={{ background: color(p) }} />
                  {m.slice(0, 1)}
                </span>
              )
            })}
          </div>
          {draft
            ? phases.map((p, i) => (
                <div key={p.id} className="year-edit">
                  <div className="row">
                    <input aria-label="Name der Phase" value={p.name} onChange={(e) => upd(i, { name: e.target.value })} />
                    {select('von', p.from, (from) => upd(i, { from }))}
                    {select('bis', p.to, (to) => upd(i, { to }))}
                    <button className="icon" aria-label={`${p.name} entfernen`} onClick={() => setDraft(phases.filter((_, j) => j !== i))}>
                      ✕
                    </button>
                  </div>
                  <input aria-label="Schwerpunkt" value={p.focus} placeholder="Schwerpunkt" onChange={(e) => upd(i, { focus: e.target.value })} />
                </div>
              ))
            : phases.map((p) => (
                <div key={p.id} className="year-row">
                  <i style={{ background: color(p) }} />
                  <span>
                    <b>{p.name}</b> <span className="muted small">{`${MONTHS_SHORT[p.from - 1]} bis ${MONTHS_SHORT[p.to - 1]}`}</span>
                    <span className="sub">{p.focus}</span>
                    {targets
                      .filter((g) => inPhase(p, Number(g.target!.slice(5, 7))))
                      .map((g) => (
                        <span key={g.id} className="sub">
                          🎯 {g.text}
                        </span>
                      ))}
                  </span>
                </div>
              ))}
          {!config.phases && !draft && <p className="hint">Das ist ein Vorschlag. Pass die Phasen an, wie du dein Jahr siehst.</p>}
          <div className="actions">
            {draft ? (
              <>
                <button className="btn small primary" disabled={busy} onClick={submit}>
                  Speichern
                </button>
                <button className="btn small" onClick={() => setDraft([...phases, { id: newId(), name: '', from: month, to: month, focus: '' }])}>
                  + Phase
                </button>
                <button className="btn small" onClick={() => setDraft(null)}>
                  Abbrechen
                </button>
              </>
            ) : (
              <button className="btn small" onClick={() => setDraft(phases)}>
                Anpassen
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
