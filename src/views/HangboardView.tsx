import { safeSet } from '../lib/idb'
import { useState } from 'react'
import { fmtDuration, today } from '../lib/dates'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import { CRIMP_TEMPLATES, HANG_TEMPLATES } from '../lib/templates'
import type { FingerBlock, HangRoutine, Session } from '../lib/types'
import { FingerEditor } from './SessionEditor'
import { HANG_DRAFT } from './FingerTrainer'
import { buildSteps } from '../lib/fingerSteps'

// Hangboard und Crimpblock: Routinen auswählen, speichern, bearbeiten und mit Timer (oder Tindeq) durchgehen.

export type Tool = 'hang' | 'crimp'
const TOOL = {
  hang: { title: '✋ Hangboard', route: 'hangboard', key: 'hangRoutines', templates: HANG_TEMPLATES, newName: 'Meine Hangboard-Routine', tool: 'hangboard' },
  crimp: { title: '🧱 Crimpblock', route: 'crimpblock', key: 'crimpRoutines', templates: CRIMP_TEMPLATES, newName: 'Meine Crimpblock-Routine', tool: 'crimpblock' },
} as const
const HAND_SHORT: Record<string, string> = { both: '', left: ' L', right: ' R', alternate: ' L/R abw.', each: ' L+R', eachSet: ' L→R' }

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
  blocks
    .map((b) => `${b.sets}×${b.reps} ${b.hangSec}s/${b.restSec}s${b.edgeMm ? ` ${b.edgeMm} mm` : ''}${HAND_SHORT[b.hand] ?? ''}${b.mode === 'pull' ? ' · Tindeq' : b.mode === 'lift' ? ' · Gewicht' : ''}`)
    .join(' · ')

export function startHangSession(name: string, blocks: FingerBlock[], tool: Tool = 'hang') {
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
    finger: { tool: TOOL[tool].tool, blocks: blocks.map((b) => ({ ...b })) },
  }
  safeSet(HANG_DRAFT, JSON.stringify(s))
  // Mit Tindeq: Trainer mit Live-Kraftkurve, sonst Vollbild-Timer
  go(`${blocks.some((b) => b.mode === 'pull') ? 'train' : 'hangtimer'}/${s.id}`)
}

export function HangboardView({ edit, tool = 'hang' }: { edit?: string; tool?: Tool }) {
  const { config } = useStore()
  const T = TOOL[tool]
  const own = config[T.key] ?? []
  if (edit) return <RoutineEditor key={edit} tool={tool} routine={edit === 'neu' ? undefined : own.find((r) => r.id === edit)} />

  return (
    <div className="page tracker">
      <h2>{T.title}</h2>
      <p className="hint">
        {tool === 'hang'
          ? 'Routine wählen, Zusatzgewicht einstellen und starten. Der Vollbild-Timer führt dich mit Farbe und Ton durch Hängen, Pausen und Satzpausen.'
          : 'Einarmig, links und rechts getrennt. Mit Gewicht: Kilo pro Hand einstellen, der Vollbild-Timer zeigt gross, welche Hand dran ist. Mit Tindeq: Zielkraft pro Hand, live gemessen.'}
      </p>
      <div className="row2">
        <button className="btn primary" onClick={() => go(`${T.route}/neu`)}>
          + Neue Routine
        </button>
        <button className="btn" onClick={() => go('messen')}>
          📈 Kraft messen
        </button>
      </div>

      <div className="trk-label">Meine Routinen</div>
      {own.length === 0 && <p className="muted">Noch keine eigenen Routinen. Lege eine an oder speichere eine Vorlage als eigene.</p>}
      {own.map((r) => (
        <RoutineCard key={r.id} tool={tool} name={r.name} blocks={r.blocks} onEdit={() => go(`${T.route}/${r.id}`)} />
      ))}

      <div className="trk-label">Vorlagen</div>
      {T.templates.map((t) => (
        <RoutineCard key={t.name} tool={tool} name={t.name} blocks={t.blocks} template />
      ))}
    </div>
  )
}

function RoutineCard({ name, blocks, onEdit, template, tool }: { name: string; blocks: FingerBlock[]; onEdit?: () => void; template?: boolean; tool: Tool }) {
  const T = TOOL[tool]
  const { config, saveConfig } = useStore()
  const [busy, setBusy] = useState(false)
  const copy = async () => {
    setBusy(true)
    try {
      const r: HangRoutine = { id: newId(), name: `${name} (eigene)`, blocks: blocks.map((b) => ({ ...b })) }
      await saveConfig({ ...config, [T.key]: [...(config[T.key] ?? []), r] })
      go(`${T.route}/${r.id}`)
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
          {fmtMin(totalSec(blocks))} gesamt · davon {fmtMin(durations(blocks).work)} {tool === 'hang' ? 'hängen' : 'ziehen'}, {fmtMin(durations(blocks).rest)} Pausen
        </span>
      </div>
      <div className="routine-actions">
        <button className="btn primary" onClick={() => startHangSession(name, blocks, tool)}>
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

function RoutineEditor({ routine, tool }: { routine?: HangRoutine; tool: Tool }) {
  const { config, saveConfig } = useStore()
  const T = TOOL[tool]
  const [name, setName] = useState(routine?.name ?? T.newName)
  const [blocks, setBlocks] = useState<FingerBlock[]>(routine?.blocks ?? [])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const list = config[T.key] ?? []

  const persist = async (next: HangRoutine[]) => {
    setBusy(true)
    setErr('')
    try {
      await saveConfig({ ...config, [T.key]: next })
      go(T.route)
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
      <h2>{routine ? 'Routine bearbeiten' : tool === 'hang' ? 'Neue Hangboard-Routine' : 'Neue Crimpblock-Routine'}</h2>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <FingerEditor blocks={blocks} onChange={setBlocks} tool={tool} />
      {blocks.length > 0 && (
        <p className="hint">
          Dauer {fmtMin(totalSec(blocks))} inkl. aller Pausen (davon {fmtMin(durations(blocks).work)} {tool === 'hang' ? 'hängen' : 'ziehen'}, {fmtMin(durations(blocks).rest)} Pausen, Satzpausen, Handwechsel, 2 min zwischen Blöcken und 5 s Vorbereitung)
        </p>
      )}
      {err && <p className="error">{err}</p>}
      <div className="actions">
        <button className="btn primary" disabled={busy || !blocks.length} onClick={saveIt}>
          Speichern
        </button>
        {blocks.length > 0 && (
          <button className="btn" onClick={() => startHangSession(name, blocks, tool)}>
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
