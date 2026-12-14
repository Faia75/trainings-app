import { useState } from 'react'
import { PALETTE, colorInfo, gymsOf } from '../lib/climbing'
import { newId, useStore } from '../lib/store'
import type { Gym } from '../lib/types'

/** Boulderhallen mit eigenem Farbcode (leicht -> schwer) verwalten. */
export function GymSettings() {
  const { config, saveConfig } = useStore()
  const [gyms, setGyms] = useState<Gym[]>(() => gymsOf(config).map((g) => ({ ...g, colors: [...g.colors] })))
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const dirty = JSON.stringify(gyms) !== JSON.stringify(gymsOf(config))

  const upd = (id: string, p: Partial<Gym>) => setGyms(gyms.map((g) => (g.id === id ? { ...g, ...p } : g)))
  const move = (g: Gym, i: number, d: number) => {
    const c = [...g.colors]
    ;[c[i], c[i + d]] = [c[i + d], c[i]]
    upd(g.id, { colors: c })
  }
  const add = () => {
    const g: Gym = { id: newId(), name: 'Neue Halle', colors: [] }
    setGyms([...gyms, g])
    setOpen(g.id)
  }
  const persist = async () => {
    setBusy(true)
    setMsg('')
    try {
      await saveConfig({ ...config, gyms: gyms.map((g) => ({ ...g, name: g.name.trim() || 'Halle' })) })
      setMsg('Gespeichert.')
    } catch (e) {
      setMsg(String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h3>Boulderhallen & Farbcodes</h3>
      <p className="hint">Pro Halle die Griff-Farben von leicht nach schwer. Beim Aufzeichnen wählst du die Halle, die Farbtasten passen sich an.</p>
      {gyms.map((g, gi) => (
        <div key={g.id} className="card gym-card">
          <div className="gym-head" onClick={() => setOpen(open === g.id ? null : g.id)}>
            <b>{g.name || 'Halle'}</b>
            {gi === 0 && <span className="pill">Standard</span>}
            <span className="gym-strip mini">
              {g.colors.map((k) => (
                <i key={k} style={{ background: colorInfo(k)?.hex, outline: k === 'schwarz' ? '1px solid #475569' : undefined }} />
              ))}
            </span>
            <span className="muted">{open === g.id ? '▾' : '▸'}</span>
          </div>
          {open === g.id && (
            <div className="gym-edit">
              <label>
                Name
                <input value={g.name} onChange={(e) => upd(g.id, { name: e.target.value })} />
              </label>
              <div className="trk-label">Reihenfolge (leicht → schwer)</div>
              {g.colors.length === 0 && <p className="muted small">Noch keine Farben. Unten antippen, in der Reihenfolge von leicht nach schwer.</p>}
              {g.colors.map((k, i) => {
                const c = colorInfo(k)!
                return (
                  <div key={k} className="gym-color">
                    <span className="gym-rank">{i + 1}</span>
                    <span className="gym-chip" style={{ background: c.hex, color: c.ink }}>
                      {k}
                    </span>
                    <button className="icon" disabled={i === 0} onClick={() => move(g, i, -1)} aria-label="leichter">
                      ↑
                    </button>
                    <button className="icon" disabled={i === g.colors.length - 1} onClick={() => move(g, i, 1)} aria-label="schwerer">
                      ↓
                    </button>
                    <button className="icon" onClick={() => upd(g.id, { colors: g.colors.filter((x) => x !== k) })} aria-label="entfernen">
                      ✕
                    </button>
                  </div>
                )
              })}
              <div className="trk-label">Farbe hinzufügen</div>
              <div className="gym-palette">
                {PALETTE.filter((c) => !g.colors.includes(c.key)).map((c) => (
                  <button key={c.key} style={{ background: c.hex, color: c.ink }} onClick={() => upd(g.id, { colors: [...g.colors, c.key] })}>
                    {c.key}
                  </button>
                ))}
              </div>
              <div className="row2">
                <button className="btn small" disabled={gi === 0} onClick={() => setGyms([g, ...gyms.filter((x) => x.id !== g.id)])}>
                  Als Standard
                </button>
                <button
                  className="btn small danger"
                  disabled={gyms.length < 2}
                  onClick={() => confirm(`Halle „${g.name}“ löschen? Bisherige Einträge behalten ihre Farbe.`) && setGyms(gyms.filter((x) => x.id !== g.id))}
                >
                  Halle löschen
                </button>
              </div>
            </div>
          )}
        </div>
      ))}
      <div className="row2">
        <button className="btn" onClick={add}>
          + Halle
        </button>
        <button className="btn primary" disabled={busy || !dirty || gyms.some((g) => !g.colors.length)} onClick={persist}>
          {busy ? 'Speichere …' : 'Speichern'}
        </button>
      </div>
      {msg && <p className="hint">{msg}</p>}
    </section>
  )
}
