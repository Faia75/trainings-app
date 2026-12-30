import { ShareNote } from '../components/NoteField'
import { normHold } from '../lib/exerciseLog'
import { allDevices, holdOf } from '../lib/devices'
import { useState } from 'react'
import { ALL_TYPES, typeInfo } from '../lib/categories'
import { today } from '../lib/dates'
import { back, go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import type { Exercise, FingerBlock, Grip, Hand, Intensity, Problem, Section, Session, SessionType, Status } from '../lib/types'
import { CRIMP_TEMPLATES, FINGER_TEMPLATES } from '../lib/templates'
import { StepsEditor } from '../components/StepsEditor'
import { cleanSteps, sessionFtp } from '../lib/power'
import { stepsMin } from '../lib/steps'
import { StravaChoice } from '../components/StravaChoice'

const GRIPS: Grip[] = ['half crimp', 'open hand', 'full crimp', 'pinch', 'sloper', 'pocket', 'other']

export const emptyBlock = (): FingerBlock => ({
  name: 'Max Hangs',
  mode: 'hang',
  grip: 'half crimp',
  edgeMm: 20,
  hand: 'both',
  hangSec: 10,
  restSec: 180,
  reps: 1,
  sets: 5,
  setRestSec: 0,
})

const emptyCrimp = (): FingerBlock => ({
  name: 'Max Lifts 20 mm',
  mode: 'lift',
  grip: 'half crimp',
  edgeMm: 20,
  hand: 'each',
  hangSec: 10,
  restSec: 120,
  reps: 1,
  sets: 5,
  setRestSec: 0,
  switchSec: 10,
})
const perHand = (b: FingerBlock) => b.mode === 'lift' || (b.mode === 'pull' && b.hand !== 'both')

type EditorProps = { id?: string; date?: string; type?: SessionType; plan?: string }

/** Beim Neuladen ist die Einheit noch nicht da: Das Formular erst öffnen, wenn sie geladen ist, sonst wäre es leer. */
export function SessionEditor(p: EditorProps) {
  const { get } = useStore()
  if (p.id && !get(p.id)) return <div className="page"><p className="muted">Einheit nicht gefunden (evtl. noch am Laden).</p></div>
  return <Editor {...p} />
}

function Editor({ id, date, type, plan }: EditorProps) {
  const { get, save, config } = useStore()
  const existing = id ? get(id) : undefined
  const initType: SessionType = existing?.type ?? type ?? 'boulder'
  const [s, setS] = useState<Session>(
    () =>
      existing ?? {
        id: newId(),
        date: date ?? today(),
        section: typeInfo(initType).section,
        type: initType,
        status: plan || (date ?? today()) > today() ? 'planned' : 'done',
        title: typeInfo(initType).label,
        source: 'app',
        ...(plan ? { planId: plan } : {}),
      },
  )
  const [opened] = useState(existing) // Stand beim Öffnen: Nur was hier geändert wird, geht hoch
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (id && !existing) return <div className="page"><p className="muted">Einheit nicht gefunden.</p></div>

  const set = <K extends keyof Session>(k: K, v: Session[K]) => setS((p) => ({ ...p, [k]: v }))
  const setType = (t: SessionType) =>
    setS((p) => ({
      ...p,
      type: t,
      section: typeInfo(t).section as Section,
      title: !p.title || p.title === typeInfo(p.type).label ? typeInfo(t).label : p.title,
    }))

  const submit = async () => {
    setBusy(true)
    setErr(null)
    try {
      const clean: Session = { ...s }
      if (clean.finger && clean.finger.blocks.length === 0 && !clean.finger.results?.length) delete clean.finger
      if (clean.problems?.length === 0) delete clean.problems
      if (clean.exercises?.length === 0) delete clean.exercises
      if (!clean.steps?.length) delete clean.steps
      else {
        clean.steps = cleanSteps(clean.steps)
        if (!clean.durationMin) clean.durationMin = stepsMin(clean.steps)
      }
      if (clean.quality === undefined) delete clean.quality
      if (clean.interval === undefined) delete clean.interval
      if (clean.strava === undefined) delete clean.strava
      await save(clean, opened ?? existing)
      go(`s/${encodeURIComponent(clean.id)}`)
    } catch (e) {
      setErr(String((e as Error).message ?? e))
      setBusy(false)
    }
  }

  const t = s.type
  const showFinger = t === 'finger' || !!s.finger
  const showProblems = t === 'board' || t === 'boulder' || !!s.problems
  const showExercises = ['technique', 'mobility', 'strength', 'rope', 'rehab', 'stretch', 'prevention', 'physio'].includes(t) || !!s.exercises

  return (
    <div className="page form">
      <h2>{existing ? 'Einheit bearbeiten' : 'Neue Einheit'}</h2>

      <label>Art</label>
      <div className="type-grid">
        {ALL_TYPES.map((x) => (
          <button
            key={x}
            className={`type-btn ${t === x ? 'on' : ''}`}
            style={{ '--c': typeInfo(x).color } as React.CSSProperties}
            onClick={() => setType(x)}
          >
            {typeInfo(x).icon} {typeInfo(x).label}
          </button>
        ))}
      </div>

      {t === 'strength' && (
        <>
          <label>Zählt zu</label>
          <div className="seg">
            {(['climbing', 'endurance'] as Section[]).map((x) => (
              <button key={x} className={s.section === x ? 'on' : ''} onClick={() => set('section', x)}>
                {x === 'climbing' ? 'Klettern' : 'Ausdauer'}
              </button>
            ))}
          </div>
        </>
      )}
      {s.section === 'endurance' && t !== 'strength' && (
        <>
          <label>Intervall-Einheit (roter Blitz)</label>
          <div className="seg">
            {([undefined, true, false] as (boolean | undefined)[]).map((x) => (
              <button key={String(x)} className={s.interval === x ? 'on' : ''} onClick={() => set('interval', x)}>
                {x === undefined ? 'Automatisch' : x ? 'Ja' : 'Nein'}
              </button>
            ))}
          </div>
        </>
      )}

      <label>
        Titel
        <input value={s.title} onChange={(e) => set('title', e.target.value)} />
      </label>
      <div className="row">
        <label>
          Datum
          <input type="date" value={s.date} onChange={(e) => set('date', e.target.value)} />
        </label>
        <label>
          Zeit
          <input type="time" value={s.time ?? ''} onChange={(e) => set('time', e.target.value || undefined)} />
        </label>
      </div>
      <div className="row">
        <label>
          Status
          <select value={s.status} onChange={(e) => set('status', e.target.value as Status)}>
            <option value="planned">Geplant</option>
            <option value="done">Erledigt</option>
            <option value="skipped">Ausgelassen</option>
          </select>
        </label>
        <label>
          Dauer (min)
          <input type="number" inputMode="numeric" value={s.durationMin ?? ''} onChange={(e) => set('durationMin', num(e.target.value))} />
        </label>
      </div>
      <div className="row">
        <label>
          RPE (1–10)
          <input type="number" inputMode="numeric" min={1} max={10} value={s.rpe ?? ''} onChange={(e) => set('rpe', num(e.target.value))} />
        </label>
        <label>
          Intensität
          <select value={s.intensity ?? ''} onChange={(e) => set('intensity', (e.target.value || undefined) as Intensity | undefined)}>
            <option value="">–</option>
            <option value="easy">{s.section === 'endurance' ? 'Locker (Z1–2)' : 'Locker'}</option>
            <option value="moderate">{s.section === 'endurance' ? 'Mittel (Z3)' : 'Mittel'}</option>
            <option value="hard">{s.section === 'endurance' ? 'Hart (Z4–5)' : 'Hart'}</option>
          </select>
        </label>
      </div>
      {showFinger && s.status === 'done' && (
        <label>
          Ausführung (1–5 Sterne)
          <select value={s.quality ?? ''} onChange={(e) => set('quality', num(e.target.value))}>
            <option value="">nicht bewertet</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {'★'.repeat(n)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        Ort
        <input value={s.location ?? ''} onChange={(e) => set('location', e.target.value || undefined)} />
      </label>
      {t === 'board' && (
        <div className="row">
          <label>
            Board
            <input
              list="boards"
              value={s.board?.name ?? ''}
              onChange={(e) => set('board', { ...s.board, name: e.target.value })}
            />
            <datalist id="boards">
              <option>Tension Board 2</option>
              <option>Tension Board 1</option>
              <option>Kilter Board</option>
              <option>Moonboard</option>
            </datalist>
          </label>
          <label>
            Winkel (°)
            <input
              type="number"
              inputMode="numeric"
              value={s.board?.angle ?? ''}
              onChange={(e) => set('board', { name: s.board?.name ?? '', angle: num(e.target.value) })}
            />
          </label>
        </div>
      )}
      <label>
        Notizen
        <textarea rows={3} value={s.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} />
      </label>
      {s.status === 'done' && (
        <label>
          Deine Notiz fürs nächste Mal
          <textarea rows={2} value={s.comment ?? ''} onChange={(e) => set('comment', e.target.value || undefined)} />
        </label>
      )}
      {s.section === 'endurance' && t !== 'strength' && <StepsEditor ride={t === 'ride' ? { ftp: sessionFtp(s, config) } : undefined} steps={s.steps ?? []} onChange={(x) => set('steps', x)} />}
      {s.comment && s.source !== 'strava' && <ShareNote on={!!s.stravaNote} onChange={(v) => set('stravaNote', v || undefined)} />}
      <StravaChoice s={s} onChange={(v) => set('strava', v)} />

      {showFinger && <FingerEditor blocks={s.finger?.blocks ?? []} onChange={(blocks) => set('finger', { ...s.finger, blocks })} />}
      {showProblems && <ProblemEditor problems={s.problems ?? []} onChange={(p) => set('problems', p)} />}
      {showExercises && <ExerciseEditor items={s.exercises ?? []} onChange={(x) => set('exercises', x)} />}

      {err && <p className="error">{err}</p>}
      <div className="actions sticky">
        <button className="btn" onClick={() => back()}>
          Abbrechen
        </button>
        <button className="btn primary" disabled={busy || !s.title} onClick={submit}>
          {busy ? 'Speichere…' : 'Speichern'}
        </button>
      </div>
    </div>
  )
}

const num = (v: string) => (v === '' ? undefined : Number(v))

export function FingerEditor({ blocks, onChange, tool = 'hang' }: { blocks: FingerBlock[]; onChange: (b: FingerBlock[]) => void; tool?: 'hang' | 'crimp' }) {
  const crimp = tool === 'crimp'
  const tpls = crimp ? CRIMP_TEMPLATES : [...FINGER_TEMPLATES, ...CRIMP_TEMPLATES]
  const upd = (i: number, p: Partial<FingerBlock>) => onChange(blocks.map((b, j) => (j === i ? { ...b, ...p } : b)))
  const move = (i: number, d: number) => {
    const next = [...blocks]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    onChange(next)
  }
  return (
    <section>
      <h3>Fingerkraft-Blöcke</h3>
      <div className="row wrap">
        <select
          value=""
          onChange={(e) => {
            const tpl = tpls.find((x) => x.name === e.target.value)
            if (tpl) onChange([...blocks, ...tpl.blocks.map((b) => ({ ...b }))])
          }}
        >
          <option value="">+ Vorlage einfügen…</option>
          {tpls.map((x) => (
            <option key={x.name}>{x.name}</option>
          ))}
        </select>
        <button className="btn small" onClick={() => onChange([...blocks, crimp ? emptyCrimp() : emptyBlock()])}>
          + Leerer Block
        </button>
      </div>
      {blocks.map((b, i) => (
        <div key={i} className="card editor-block">
          <div className="row">
            <input value={b.name} onChange={(e) => upd(i, { name: e.target.value })} />
            <button className="icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Nach oben">
              ↑
            </button>
            <button className="icon" disabled={i === blocks.length - 1} onClick={() => move(i, 1)} aria-label="Nach unten">
              ↓
            </button>
            <button className="icon" onClick={() => onChange(blocks.filter((_, j) => j !== i))} aria-label="Block entfernen">
              ✕
            </button>
          </div>
          <div className="grid3">
            <label>
              Modus
              <select value={b.mode} onChange={(e) => upd(i, { mode: e.target.value as FingerBlock['mode'] })}>
                {!crimp && <option value="hang">Hang</option>}
                <option value="lift">{crimp ? 'Gewicht' : 'Crimpblock'}</option>
                <option value="pull">Tindeq</option>
              </select>
            </label>
            <label>
              Griff
              <select value={b.grip} onChange={(e) => upd(i, { grip: e.target.value as Grip })}>
                {GRIPS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            {b.mode !== 'hang' && (
              <label>
                Crimpblock-Griff
                <select
                  value={b.device && b.hold ? `${b.device}|${b.hold}` : ''}
                  onChange={(e) => {
                    const [device, hold] = e.target.value.split('|')
                    const h = holdOf(device, hold)
                    upd(i, h ? { device, hold, grip: h.grip, edgeMm: h.kind === 'pinch' ? undefined : h.sizeMm } : { device: undefined, hold: undefined })
                  }}
                >
                  <option value="">– ohne Skizze</option>
                  {allDevices().map((d) => (
                    <optgroup key={d.id} label={d.name}>
                      {d.holds.map((h) => (
                        <option key={h.id} value={`${d.id}|${h.id}`}>
                          {h.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            )}
            <label>
              Leiste mm
              <input type="number" inputMode="numeric" value={b.edgeMm ?? ''} onChange={(e) => upd(i, { edgeMm: num(e.target.value) })} />
            </label>
            <label>
              Hand
              <select value={b.hand} onChange={(e) => upd(i, { hand: e.target.value as Hand })}>
                {!crimp && <option value="both">Beide</option>}
                <option value="each">L+R je Wdh.</option>
                <option value="eachSet">Satz L, dann Satz R</option>
                <option value="alternate">Abwechselnd L/R</option>
                <option value="left">Links</option>
                <option value="right">Rechts</option>
              </select>
            </label>
            <label>
              Sätze
              <input type="number" inputMode="numeric" value={b.sets} onChange={(e) => upd(i, { sets: Number(e.target.value) || 1 })} />
            </label>
            <label>
              Wdh.
              <input type="number" inputMode="numeric" value={b.reps} onChange={(e) => upd(i, { reps: Number(e.target.value) || 1 })} />
            </label>
            <label>
              {b.mode === 'hang' ? 'Hang s' : 'Zug s'}
              <input type="number" inputMode="numeric" value={b.hangSec} onChange={(e) => upd(i, { hangSec: Number(e.target.value) || 1 })} />
            </label>
            <label>
              Pause s
              <input type="number" inputMode="numeric" value={b.restSec} onChange={(e) => upd(i, { restSec: Number(e.target.value) || 0 })} />
            </label>
            <label>
              Satzpause s
              <input type="number" inputMode="numeric" value={b.setRestSec} onChange={(e) => upd(i, { setRestSec: Number(e.target.value) || 0 })} />
            </label>
            {(b.hand === 'each' || b.hand === 'eachSet') && (
              <label>
                Handwechsel s
                <input type="number" inputMode="numeric" value={b.switchSec ?? 5} onChange={(e) => upd(i, { switchSec: Number(e.target.value) || 0 })} />
              </label>
            )}
            {b.mode !== 'hang' && (
              <>
                <label>
                  Test
                  <select value={b.test ?? ''} onChange={(e) => upd(i, { test: (e.target.value || undefined) as FingerBlock['test'] })}>
                    <option value="">–</option>
                    <option value="mvc">Max-Test (MVC)</option>
                    <option value="cf">CF-Test</option>
                  </select>
                </label>
                <label>
                  Ziel in % von
                  <select value={b.pctOf ?? ''} onChange={(e) => upd(i, { pctOf: (e.target.value || undefined) as FingerBlock['pctOf'] })}>
                    <option value="">– (fixe kg)</option>
                    <option value="mvc">MVC</option>
                    <option value="cf">CF</option>
                  </select>
                </label>
                {b.pctOf && b.grip !== 'half crimp' && (
                  <label>
                    Referenz
                    <select value={b.refGrip ?? ''} onChange={(e) => upd(i, { refGrip: (e.target.value || undefined) as Grip | undefined })}>
                      <option value="">eigener Griff ({b.grip})</option>
                      <option value="half crimp">Half Crimp (Standard)</option>
                    </select>
                  </label>
                )}
                {b.pctOf && (
                  <label>
                    %
                    <input type="number" inputMode="numeric" value={b.pct ?? ''} onChange={(e) => upd(i, { pct: num(e.target.value) })} />
                  </label>
                )}
              </>
            )}
            {perHand(b) && b.pctOf && b.pct ? (
              <p className="muted">kg pro Hand werden beim Start aus dem Fingerkraft-Profil berechnet.</p>
            ) : perHand(b) ? (
              <>
                <label>
                  {b.mode === 'lift' ? 'kg links' : 'Ziel L kg'}
                  <input type="number" inputMode="decimal" step="0.5" value={b.kgL ?? ''} onChange={(e) => upd(i, { kgL: num(e.target.value) })} />
                </label>
                <label>
                  {b.mode === 'lift' ? 'kg rechts' : 'Ziel R kg'}
                  <input type="number" inputMode="decimal" step="0.5" value={b.kgR ?? ''} onChange={(e) => upd(i, { kgR: num(e.target.value) })} />
                </label>
              </>
            ) : b.mode === 'hang' ? (
              <label>
                Zusatz kg
                <input type="number" inputMode="decimal" step="0.5" value={b.addedKg ?? ''} placeholder="0" onChange={(e) => upd(i, { addedKg: num(e.target.value) })} />
              </label>
            ) : (
              <label>
                Ziel kg
                <input type="number" inputMode="decimal" value={b.targetKg ?? ''} onChange={(e) => upd(i, { targetKg: num(e.target.value) })} />
              </label>
            )}
          </div>
        </div>
      ))}
    </section>
  )
}

function ProblemEditor({ problems, onChange }: { problems: Problem[]; onChange: (p: Problem[]) => void }) {
  const upd = (i: number, p: Partial<Problem>) => onChange(problems.map((b, j) => (j === i ? { ...b, ...p } : b)))
  return (
    <section>
      <h3>Boulder / Probleme</h3>
      {problems.map((p, i) => (
        <div key={i} className="row problem-edit">
          <input className="grade-in" placeholder="7a" value={p.grade} onChange={(e) => upd(i, { grade: e.target.value })} />
          <input placeholder="Name" value={p.name ?? ''} onChange={(e) => upd(i, { name: e.target.value || undefined })} />
          <input
            className="num-in"
            type="number"
            inputMode="numeric"
            placeholder="Vers."
            value={p.attempts ?? ''}
            onChange={(e) => upd(i, { attempts: num(e.target.value) })}
          />
          <label className="check">
            <input type="checkbox" checked={p.sent} onChange={(e) => upd(i, { sent: e.target.checked, ...(e.target.checked && p.result === 'blocks' ? { result: 'redpoint', blocks: undefined } : {}) })} /> ✓
          </label>
          <button className="icon" onClick={() => onChange(problems.filter((_, j) => j !== i))} aria-label="Entfernen">
            ✕
          </button>
        </div>
      ))}
      <button className="btn small" onClick={() => onChange([...problems, { grade: problems.at(-1)?.grade ?? '', sent: false }])}>
        + Problem
      </button>
    </section>
  )
}

function ExerciseEditor({ items: raw, onChange }: { items: Exercise[]; onChange: (x: Exercise[]) => void }) {
  const items = raw.map(normHold)
  const upd = (i: number, p: Partial<Exercise>) => onChange(items.map((b, j) => (j === i ? { ...b, ...p } : b)))
  return (
    <section>
      <h3>Übungen</h3>
      {items.map((x, i) => (
        <div key={i} className="card editor-block">
          <div className="row">
            <input placeholder="Übung" value={x.name} onChange={(e) => upd(i, { name: e.target.value })} />
            <button className="icon" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Entfernen">
              ✕
            </button>
          </div>
          <div className="grid3">
            <label>
              Sätze
              <input type="number" inputMode="numeric" value={x.sets ?? ''} onChange={(e) => upd(i, { sets: num(e.target.value) })} />
            </label>
            <label>
              Wdh.
              <input type="number" inputMode="numeric" value={x.reps ?? ''} onChange={(e) => upd(i, { reps: num(e.target.value) })} />
            </label>
            <label>
              Dauer s
              <input type="number" inputMode="numeric" value={x.durationSec ?? ''} onChange={(e) => upd(i, { durationSec: num(e.target.value) })} />
            </label>
          </div>
          <input placeholder="Last / Notiz" value={x.load ?? ''} onChange={(e) => upd(i, { load: e.target.value || undefined })} />
        </div>
      ))}
      <button className="btn small" onClick={() => onChange([...items, { name: '' }])}>
        + Übung
      </button>
    </section>
  )
}
