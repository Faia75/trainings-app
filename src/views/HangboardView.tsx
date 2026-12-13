import { useState } from 'react'
import { fmtDuration, today } from '../lib/dates'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import { FINGER_TEMPLATES } from '../lib/templates'
import type { FingerBlock, HangRoutine, Session } from '../lib/types'
import { FingerEditor } from './SessionEditor'
import { HANG_DRAFT, buildSteps } from './FingerTrainer'

// Hangboard: Routinen auswählen, speichern, bearbeiten und mit Timer (und optional Tindeq) durchgehen.

// Gleiche Schrittfolge wie im Trainer: Vorbereitung, Hängen, Pausen, Satzpausen und Blockpausen
const durations = (blocks: FingerBlock[]) => {
  const steps = buildSteps(blocks)
  const work = steps.filter((x) => x.kind === 'work').reduce((a, x) => a + x.sec, 0)
  const total = steps.reduce((a, x) => a + x.sec, 0)
  return { work, rest: total - work, total }
}
const totalSec = (blocks: FingerBlock[]) => durations(blocks).total
const fmtMin = (sec: number) => (sec < 60 ? `${sec} s` : fmtDuration(Math.round(sec / 60)))

const summary = (blocks: FingerBlock[]) =>
  blocks.map((b) => `${b.sets}×${b.reps} ${b.hangSec}s/${b.restSec}s${b.edgeMm ? ` ${b.edgeMm} mm` : ''}`).join(' · ')

export function startHangSession(name: string, blocks: FingerBlock[]) {
  const now = new Date()
  const s: Session = {
    id: newId(),
    date: today(),
    time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    section: 'climbing',
    type: 'finger',
    status: 'planned',
    title: name,
    source: 'app',
    finger: { blocks: blocks.map((b) => ({ ...b })) },
  }
  localStorage.setItem(HANG_DRAFT, JSON.stringify(s))
  go(`train/${s.id}`)
}

export function HangboardView({ edit }: { edit?: string }) {
  const { config } = useStore()
  const own = config.hangRoutines ?? []
  if (edit) return <RoutineEditor key={edit} routine={edit === 'neu' ? undefined : own.find((r) => r.id === edit)} />

  return (
    <div className="page tracker">
      <h2>✋ Hangboard</h2>
      <p className="hint">Routine wählen und starten. Der Timer führt dich durch Hängen, Pausen und Satzpausen, mit Ton. Mit verbundenem Tindeq wird zusätzlich die Kraft gemessen.</p>
      <div className="row2">
        <button className="btn primary" onClick={() => go('hangboard/neu')}>
          + Neue Routine
        </button>
        <button className="btn" onClick={() => go('messen')}>
          📈 Kraft messen
        </button>
      </div>

      <div className="trk-label">Meine Routinen</div>
      {own.length === 0 && <p className="muted">Noch keine eigenen Routinen. Lege eine an oder speichere eine Vorlage als eigene.</p>}
      {own.map((r) => (
        <RoutineCard key={r.id} name={r.name} blocks={r.blocks} onEdit={() => go(`hangboard/${r.id}`)} />
      ))}

      <div className="trk-label">Vorlagen</div>
      {FINGER_TEMPLATES.map((t) => (
        <RoutineCard key={t.name} name={t.name} blocks={t.blocks} template />
      ))}
    </div>
  )
}

function RoutineCard({ name, blocks, onEdit, template }: { name: string; blocks: FingerBlock[]; onEdit?: () => void; template?: boolean }) {
  const { config, saveConfig } = useStore()
  const [busy, setBusy] = useState(false)
  const copy = async () => {
    setBusy(true)
    try {
      const r: HangRoutine = { id: newId(), name: `${name} (eigene)`, blocks: blocks.map((b) => ({ ...b })) }
      await saveConfig({ ...config, hangRoutines: [...(config.hangRoutines ?? []), r] })
      go(`hangboard/${r.id}`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="card routine">
      <div className="routine-main">
        <b>{name}</b>
        <span className="sub">
          {summary(blocks)}
          <br />
          {fmtMin(totalSec(blocks))} gesamt · davon {fmtMin(durations(blocks).work)} hängen, {fmtMin(durations(blocks).rest)} Pausen
        </span>
      </div>
      <div className="routine-actions">
        <button className="btn primary" onClick={() => startHangSession(name, blocks)}>
          ▶ Start
        </button>
        {onEdit && (
          <button className="btn" onClick={onEdit}>
            ✎
          </button>
        )}
        {template && (
          <button className="btn" disabled={busy} onClick={copy} title="Als eigene Routine speichern">
            ⧉
          </button>
        )}
      </div>
    </div>
  )
}

function RoutineEditor({ routine }: { routine?: HangRoutine }) {
  const { config, saveConfig } = useStore()
  const [name, setName] = useState(routine?.name ?? 'Meine Hangboard-Routine')
  const [blocks, setBlocks] = useState<FingerBlock[]>(routine?.blocks ?? [])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const list = config.hangRoutines ?? []

  const persist = async (next: HangRoutine[]) => {
    setBusy(true)
    setErr('')
    try {
      await saveConfig({ ...config, hangRoutines: next })
      go('hangboard')
    } catch (e) {
      setErr(String(e))
      setBusy(false)
    }
  }
  const saveIt = () => {
    const r: HangRoutine = { id: routine?.id ?? newId(), name: name.trim() || 'Routine', blocks }
    persist(routine ? list.map((x) => (x.id === r.id ? r : x)) : [...list, r])
  }

  return (
    <div className="page form">
      <h2>{routine ? 'Routine bearbeiten' : 'Neue Hangboard-Routine'}</h2>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <FingerEditor blocks={blocks} onChange={setBlocks} />
      {blocks.length > 0 && (
        <p className="hint">
          Dauer {fmtMin(totalSec(blocks))} inkl. aller Pausen (davon {fmtMin(durations(blocks).work)} hängen, {fmtMin(durations(blocks).rest)} Pausen, Satzpausen, 2 min zwischen Blöcken und 5 s Vorbereitung)
        </p>
      )}
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button className="btn primary" disabled={busy || !blocks.length} onClick={saveIt}>
          Speichern
        </button>
        {blocks.length > 0 && (
          <button className="btn" onClick={() => startHangSession(name, blocks)}>
            ▶ Ohne Speichern starten
          </button>
        )}
        {routine && (
          <button className="btn danger" disabled={busy} onClick={() => persist(list.filter((x) => x.id !== routine.id))}>
            Löschen
          </button>
        )}
      </div>
    </div>
  )
}
