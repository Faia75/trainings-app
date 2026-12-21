// Einstellungen: Crimpblöcke verwalten (eigene anlegen, bestehende und Vorlagen bearbeiten, kopieren, Griffe mit Position bearbeiten).
import { useState } from 'react'
import { DeviceSketch } from '../components/GripSketch'
import { allDevices, isBuiltIn, isModified, originalDevice, type GripDevice, type Hold, type HoldKind } from '../lib/devices'
import { newId, useStore } from '../lib/store'
import type { Grip } from '../lib/types'

const GRIPS: Grip[] = ['half crimp', 'open hand', 'full crimp', 'pinch', 'sloper', 'pocket', 'other']
const KIND: Record<HoldKind, string> = { edge: 'Leiste', pocket: 'Loch', pinch: 'Pinch' }

const newHold = (kind: HoldKind, d: GripDevice): Hold => {
  const id = `${kind}-${newId().slice(-4)}`
  if (kind === 'pinch') return { id, name: 'Pinch Kante', kind, grip: 'pinch', sizeMm: d.depth, shape: { t: 'edge', side: 'bottom' } }
  if (kind === 'pocket') return { id, name: 'Loch', kind, grip: 'pocket', sizeMm: 25, fingers: 2, shape: { t: 'circle', cx: d.w / 2, cy: d.h / 2, r: 12 } }
  return { id, name: 'Leiste 20 mm', kind, grip: 'half crimp', sizeMm: 20, fingers: 4, shape: { t: 'rect', x: 10, y: 10, w: d.w - 20, h: 20 } }
}

export function DeviceSettings() {
  const { config, saveConfig } = useStore()
  const [edit, setEdit] = useState<GripDevice | null>(null)
  const [msg, setMsg] = useState('')
  const own = config.devices ?? []

  const store = async (list: GripDevice[]) => {
    await saveConfig({ ...config, devices: list })
  }
  const copy = (d: GripDevice) =>
    setEdit({ ...structuredClone(d), id: `own-${newId()}`, name: `${d.name} (eigener)` })
  const blank = () =>
    setEdit({ id: `own-${newId()}`, name: 'Mein Crimpblock', w: 100, h: 140, depth: 30, holds: [] })

  if (edit)
    return (
      <DeviceEditor
        key={edit.id}
        device={edit}
        onCancel={() => setEdit(null)}
        builtIn={isBuiltIn(edit.id)}
        onDelete={
          own.some((d) => d.id === edit.id)
            ? async () => {
                const name = edit.name
                await store(own.filter((d) => d.id !== edit.id))
                setEdit(null)
                setMsg(isBuiltIn(edit.id) ? `${originalDevice(edit.id)!.name} auf das Original zurückgesetzt.` : `${name} gelöscht.`)
              }
            : undefined
        }
        onSave={async (d) => {
          const isNew = !allDevices().some((x) => x.id === d.id)
          await store([...own.filter((x) => x.id !== d.id), d])
          setEdit(null)
          setMsg(isNew ? `${d.name} gespeichert. Im Block-Editor unter „Crimpblock-Griff“ auswählbar.` : `${d.name} gespeichert. Routinen und Profilwerte mit diesem Block nutzen die Änderungen.`)
        }}
      />
    )

  return (
    <section>
      <p className="muted">Griffe der Blöcke erscheinen als Skizze im Training. Mit ✎ einen bestehenden Block (auch eine Vorlage) direkt anpassen, mit ⧉ als neuen Block kopieren.</p>
      {allDevices().map((d) => (
        <div key={d.id} className="card routine">
          <DeviceSketch device={d.id} height={70} />
          <div className="routine-main">
            <b>{d.name}</b>
            <span className="sub">
              {d.holds.length} Griffe · {d.w / 10} × {d.h / 10} × {d.depth / 10} cm{isModified(d.id) ? ' · Vorlage, angepasst' : isBuiltIn(d.id) ? ' · Vorlage' : ''}
            </span>
          </div>
          <div className="routine-actions">
            <button className="btn" onClick={() => setEdit(structuredClone(d))} title="Bearbeiten" aria-label={`${d.name} bearbeiten`}>
              ✎
            </button>
            <button className="btn" onClick={() => copy(d)} title="Kopieren und anpassen">
              ⧉
            </button>
          </div>
        </div>
      ))}
      <button className="btn small" onClick={blank}>
        + Neuer Crimpblock
      </button>
      {msg && <p className="hint">{msg}</p>}
    </section>
  )
}

function DeviceEditor({
  device,
  builtIn,
  onSave,
  onCancel,
  onDelete,
}: {
  device: GripDevice
  builtIn?: boolean
  onSave: (d: GripDevice) => void
  onCancel: () => void
  onDelete?: () => void
}) {
  const [d, setD] = useState<GripDevice>(device)
  const [sel, setSel] = useState<string | undefined>(device.holds[0]?.id)
  const [busy, setBusy] = useState(false)
  const n = (v: string) => (v === '' ? 0 : Number(v))
  const updHold = (id: string, p: Partial<Hold>) => setD({ ...d, holds: d.holds.map((h) => (h.id === id ? { ...h, ...p } : h)) })
  const setShape = (h: Hold, p: Record<string, number | string>) => updHold(h.id, { shape: { ...h.shape, ...p } as Hold['shape'] })
  const num = (label: string, v: number | undefined, on: (v: number) => void) => (
    <label>
      {label}
      <input type="number" inputMode="decimal" value={v ?? ''} onChange={(e) => on(n(e.target.value))} />
    </label>
  )
  const shapeType = (h: Hold, t: Hold['shape']['t']) => {
    const shapes: Record<string, Hold['shape']> = {
      rect: { t: 'rect', x: 10, y: 10, w: d.w - 20, h: 20 },
      circle: { t: 'circle', cx: d.w / 2, cy: d.h / 2, r: 12 },
      edge: { t: 'edge', side: 'bottom' },
      span: { t: 'span', x1: 20, y1: d.h / 2, x2: d.w - 20, y2: d.h / 2 },
    }
    updHold(h.id, { shape: shapes[t] })
  }

  return (
    <section>
      <h3>Crimpblock bearbeiten</h3>
      <label>
        Name
        <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      </label>
      <div className="grid3">
        {num('Breite mm', d.w, (v) => setD({ ...d, w: v }))}
        {num('Höhe mm', d.h, (v) => setD({ ...d, h: v }))}
        {num('Dicke mm', d.depth, (v) => setD({ ...d, depth: v }))}
      </div>
      <PreviewSketch device={d} hold={sel} />
      <p className="muted">Masse in mm auf der Vorderseite, gemessen von oben links. Der orange Griff ist der ausgewählte.</p>
      {device.holds.length > 0 && (
        <p className="hint">
          Änderungen gelten für alle Routinen mit diesem Block. Entfernte Griffe fehlen danach in Routinen, die sie verwenden.
          {builtIn && ' „Zurücksetzen“ stellt das Original wieder her.'}
        </p>
      )}

      {d.holds.map((h) => (
        <div key={h.id} className={`card editor-block ${sel === h.id ? 'sel' : ''}`} onClick={() => setSel(h.id)}>
          <div className="row">
            <input value={h.name} onChange={(e) => updHold(h.id, { name: e.target.value })} />
            <button className="icon" onClick={() => setD({ ...d, holds: d.holds.filter((x) => x.id !== h.id) })} aria-label="Griff entfernen">
              ✕
            </button>
          </div>
          <div className="grid3">
            <label>
              Art
              <select value={h.kind} onChange={(e) => updHold(h.id, { kind: e.target.value as HoldKind })}>
                {Object.entries(KIND).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Griffart
              <select value={h.grip} onChange={(e) => updHold(h.id, { grip: e.target.value as Grip })}>
                {GRIPS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            {num(h.kind === 'pinch' ? 'Breite mm' : 'Tiefe mm', h.sizeMm, (v) => updHold(h.id, { sizeMm: v || undefined }))}
            {h.kind !== 'pinch' && num('Finger', h.fingers, (v) => updHold(h.id, { fingers: v || undefined }))}
            {d.faces && d.faces.length > 1 && (
              <label>
                Seite
                <select value={h.face ?? 0} onChange={(e) => updHold(h.id, { face: Number(e.target.value) || undefined })}>
                  {d.faces.map((f, i) => (
                    <option key={i} value={i}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Form
              <select value={h.shape.t} onChange={(e) => shapeType(h, e.target.value as Hold['shape']['t'])}>
                <option value="rect">Rechteck / Schlitz</option>
                <option value="circle">Rundes Loch</option>
                <option value="edge">Aussenkante (Pinch)</option>
                <option value="span">Zwischen zwei Punkten (Pinch)</option>
              </select>
            </label>
            {h.shape.t === 'rect' && (
              <>
                {num('x', h.shape.x, (v) => setShape(h, { x: v }))}
                {num('y', h.shape.y, (v) => setShape(h, { y: v }))}
                {num('Breite', h.shape.w, (v) => setShape(h, { w: v }))}
                {num('Höhe', h.shape.h, (v) => setShape(h, { h: v }))}
              </>
            )}
            {h.shape.t === 'circle' && (
              <>
                {num('Mitte x', h.shape.cx, (v) => setShape(h, { cx: v }))}
                {num('Mitte y', h.shape.cy, (v) => setShape(h, { cy: v }))}
                {num('Radius', h.shape.r, (v) => setShape(h, { r: v }))}
              </>
            )}
            {h.shape.t === 'edge' && (
              <label>
                Kante
                <select value={h.shape.side} onChange={(e) => setShape(h, { side: e.target.value })}>
                  <option value="top">oben</option>
                  <option value="bottom">unten</option>
                  <option value="left">links</option>
                  <option value="right">rechts</option>
                </select>
              </label>
            )}
            {h.shape.t === 'span' && (
              <>
                {num('Daumen x', h.shape.x1, (v) => setShape(h, { x1: v }))}
                {num('Daumen y', h.shape.y1, (v) => setShape(h, { y1: v }))}
                {num('Finger x', h.shape.x2, (v) => setShape(h, { x2: v }))}
                {num('Finger y', h.shape.y2, (v) => setShape(h, { y2: v }))}
              </>
            )}
          </div>
          <label className="row">
            <input type="checkbox" checked={!!h.primary} onChange={(e) => updHold(h.id, { primary: e.target.checked || undefined })} />
            Half Crimp hier = Standard-Referenz im Fingerkraft-Profil
          </label>
          <label>
            Hinweis (optional)
            <input value={h.hint ?? ''} onChange={(e) => updHold(h.id, { hint: e.target.value || undefined })} />
          </label>
        </div>
      ))}
      <div className="row wrap">
        {(Object.keys(KIND) as HoldKind[]).map((k) => (
          <button
            key={k}
            className="btn small"
            onClick={() => {
              const h = newHold(k, d)
              setD({ ...d, holds: [...d.holds, h] })
              setSel(h.id)
            }}
          >
            + {KIND[k]}
          </button>
        ))}
      </div>
      <div className="actions">
        <button
          className="btn primary"
          disabled={busy || !d.name.trim()}
          onClick={async () => {
            setBusy(true)
            try {
              await onSave(d)
            } finally {
              setBusy(false)
            }
          }}
        >
          Speichern
        </button>
        <button className="btn" onClick={onCancel}>
          Abbrechen
        </button>
        {onDelete && (
          <button className="btn danger" onClick={onDelete}>
            {builtIn ? 'Zurücksetzen' : 'Löschen'}
          </button>
        )}
      </div>
    </section>
  )
}

/** Vorschau des gerade bearbeiteten Blocks (noch nicht gespeichert). */
function PreviewSketch({ device, hold }: { device: GripDevice; hold?: string }) {
  return <DeviceSketch device={device.id} hold={hold} height={180} override={device} />
}
