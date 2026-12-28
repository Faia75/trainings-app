import { RpeInput } from '../components/Rating'
import { PainInput, painAreas, painOrNone } from '../components/PainInput'
import type { Pain } from '../lib/types'
import { safeSet } from '../lib/idb'
import { liveChanged } from '../lib/live'
import { StravaChoice } from '../components/StravaChoice'
import { useEffect, useRef, useState } from 'react'
import { fullLog, loggedExercise, type WorkLog } from '../lib/routine'
import { CORE_ROUTINES, DEFAULT_ROUTINES, EXERCISES, EX_CAT_LABEL, exDef, routineSec, sketchOf, type ExCat, type TimedRoutine } from '../lib/exercises'
import { WorkoutProgress } from '../components/WorkoutProgress'
import { SketchStrip } from './RoutineView'
import { fmtSec } from './RoutineTimer'
import { Sketch } from '../components/Sketch'
import { fmtDuration, today } from '../lib/dates'
import { setText } from '../lib/exerciseLog'
import { beep } from '../lib/progressor'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import type { AppConfig, Exercise, Session, StrengthRoutine } from '../lib/types'

// Krafttraining live erfassen: Übungen mit Skizze, Sätze mit kg und Wiederholungen, Pausen-Timer.

interface LiveSet {
  kg?: number
  reps?: number
  sec?: number // Halteübung: Sekunden statt Wiederholungen
  done: boolean
}
interface LiveItem {
  ex: string // Bibliotheks-id oder freier Name
  name?: string // Name aus dem Plan (z.B. "Lateral Step-down links")
  note?: string
  timed?: boolean // Sätze in Sekunden
  sets: LiveSet[]
}
interface LiveStrength {
  startedAt: number
  items: LiveItem[]
  restSec: number
  restUntil?: number
  core?: { id: string; done: number; sec: number; log?: WorkLog[] }[] // Routinen-Blöcke mit Timer (Rumpf, Mobilität, Dehnen)
  planId?: string // gestartet aus einer geplanten Einheit: diese wird beim Speichern erledigt
  title?: string
}

const KEY = 'ta-live-kraft'
/** Halteübungen in Sekunden, auch wenn sie noch mit Wiederholungen gespeichert sind. */
const withTime = (it: LiveItem): LiveItem => {
  const hold = !!exDef(it.ex)?.hold
  if (!hold && !it.timed && !it.sets.some((s) => s.sec !== undefined)) return it
  return { ...it, timed: true, sets: it.sets.map(({ reps, ...s }) => ({ ...s, sec: s.sec ?? (hold ? reps : undefined) })) }
}
const load = (): LiveStrength | null => {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? 'null') as LiveStrength | null
    return l && { ...l, items: (l.items ?? []).map(withTime) }
  } catch {
    return null
  }
}

/** Timer-Routine (Rumpf, Mobilität, Dehnen) nach id: Standard- und eigene Routinen. */
export const timedRoutine = (id: string, config: AppConfig): TimedRoutine | undefined =>
  [...CORE_ROUTINES, ...DEFAULT_ROUTINES, ...(config.mobilityRoutines ?? [])].find((r) => r.id === id)

const fromRoutine = (r: StrengthRoutine): LiveItem[] =>
  r.items.map((x) => withTime({ ex: x.ex, name: x.name, sets: (x.sets.length ? x.sets : [{}]).map((st) => ({ ...st, done: false })) }))

/** Timer-Routine (Rumpf, Mobilität …) ins laufende Krafttraining übernehmen; startet eines, falls keins läuft. */
export function addCoreToStrength(id: string, done: number, sec: number, log?: WorkLog[]) {
  const live = load() ?? { startedAt: Date.now() - sec * 1000, items: [], restSec: 120 }
  safeSet(KEY, JSON.stringify({ ...live, core: [...(live.core ?? []), { id, done, sec, log }] }))
}

/** Letzte Krafteinheit mit erfassten Übungen aus der Bibliothek (für "Wie letztes Mal"). */
function lastItems(sessions: Session[]): LiveItem[] | undefined {
  const last = sessions
    .filter((s) => s.type === 'strength' && s.status === 'done' && s.exercises?.some((e) => e.setsDetail?.length && e.code))
    .sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')))[0]
  return last?.exercises
    ?.filter((e) => e.code && exDef(e.code))
    .map((e) => withTime({ ex: e.code!, sets: (e.setsDetail ?? []).map((x) => ({ ...x, done: false })) }))
}

export function StrengthLog() {
  const { sessions, save, get, config, saveConfig } = useStore()
  const [live, setLiveState] = useState<LiveStrength | null>(load)
  const [picker, setPicker] = useState(false)
  const [routinePicker, setRoutinePicker] = useState(false)
  const [saveAs, setSaveAs] = useState<string | null>(null)
  const [savedMsg, setSavedMsg] = useState('')
  const own = config.strengthRoutines ?? []
  const [finish, setFinish] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const setLive = (l: LiveStrength | null) => {
    setLiveState(l)
    if (l) safeSet(KEY, JSON.stringify(l))
    else localStorage.removeItem(KEY)
    liveChanged()
  }
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  const restLeft = live?.restUntil ? Math.ceil((live.restUntil - now) / 1000) : 0
  useEffect(() => {
    if (live?.restUntil && restLeft <= 0) {
      beep(990, 300)
      setLive({ ...live, restUntil: undefined })
    }
  })

  // Nach der letzten Serie einer Übung zur nächsten scrollen
  const curKey = live ? live.items.findIndex((x) => x.sets.some((st) => !st.done)) : -1
  const prevCur = useRef(curKey)
  useEffect(() => {
    if (curKey > prevCur.current) document.querySelector('.str-item.cur')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    prevCur.current = curKey
  }, [curKey])

  if (!live) {
    const prev = lastItems(sessions)
    return (
      <div className="page tracker">
        <h2>🏋️ Krafttraining</h2>
        <p className="muted">Übungen wählen, pro Satz Gewicht und Wiederholungen (bei Halteübungen Sekunden) eintragen und abhaken. Nach jedem Satz läuft die Pause.</p>
        <button className="trk-save" onClick={() => (setLive({ startedAt: Date.now(), items: [], restSec: 120 }), setPicker(true))}>
          ▶ Neues Training
        </button>
        {prev && prev.length > 0 && (
          <button className="btn" onClick={() => setLive({ startedAt: Date.now(), items: prev, restSec: 120 })}>
            ↻ Wie letztes Mal ({prev.map((p) => exDef(p.ex)?.name).join(', ')})
          </button>
        )}
        {own.length > 0 && <div className="trk-label">Gespeicherte Routinen</div>}
        {own.map((r) => (
          <div key={r.id} className="card routine-row">
            <button className="routine-row-main" onClick={() => setLive({ startedAt: Date.now(), items: fromRoutine(r), restSec: 120, title: r.name })}>
              <b>▶ {r.name}</b>
              <span className="sub">{r.items.map((x) => x.name ?? exDef(x.ex)?.name ?? x.ex).join(', ')}</span>
            </button>
            <button className="icon" aria-label={`Routine ${r.name} löschen`} onClick={() => confirmDiscard('Nochmals tippen zum Löschen') && saveConfig({ ...config, strengthRoutines: own.filter((x) => x.id !== r.id) })}>
              🗑
            </button>
          </div>
        ))}
        <p className="hint">Eigene Routine: Training zusammenstellen und im laufenden Training „Als Routine speichern“ tippen. Rumpf- und Mobilitätsroutinen lassen sich im Training als Block dazunehmen.</p>
      </div>
    )
  }

  const upd = (i: number, item: LiveItem) => setLive({ ...live, items: live.items.map((x, j) => (j === i ? item : x)) })
  const toggle = (i: number, k: number) => {
    const item = live.items[i]
    const nowDone = !item.sets[k].done
    const cur = item.sets[k]
    // Abgehakter Satz: Gewicht und Wdh. in die folgenden, noch leeren Sätze übernehmen
    const sets = item.sets.map((s, j) =>
      j === k ? { ...s, done: nowDone } : nowDone && j > k && !s.done ? { ...s, kg: s.kg ?? cur.kg, reps: s.reps ?? cur.reps, sec: s.sec ?? cur.sec } : s,
    )
    setLive({ ...live, items: live.items.map((x, j) => (j === i ? { ...item, sets } : x)), restUntil: nowDone ? Date.now() + live.restSec * 1000 : live.restUntil })
  }
  const mins = Math.max(1, Math.round((now - live.startedAt) / 60000))
  // Aktuelle Übung = erste mit offenem Satz; aktueller Satz = erster offener Satz darin
  const curIdx = live.items.findIndex((x) => x.sets.some((s) => !s.done))
  const cur = curIdx >= 0 ? live.items[curIdx] : undefined
  const curSet = cur ? cur.sets.findIndex((s) => !s.done) : -1
  const nameOf = (x: LiveItem) => x.name ?? exDef(x.ex)?.name ?? x.ex

  if (finish) return <Finish live={live} min={mins} onBack={() => setFinish(false)} onSaved={() => setLive(null)} save={save} plan={live.planId ? get(live.planId) : undefined} config={config} />

  return (
    <div className="page tracker strength">
      <div className="trk-head">
        <b>{live.planId ? '📋' : '🏋️'} {live.title ?? 'Krafttraining'}</b>
        <span className="trk-clock">{fmtDuration(mins)}</span>
      </div>
      {live.planId && get(live.planId)?.notes && <p className="plan-rules">{get(live.planId)!.notes}</p>}
      {live.items.length > 0 && (
        <WorkoutProgress
          items={live.items.map((x) => ({ label: nameOf(x), total: x.sets.length, done: x.sets.filter((s) => s.done).length }))}
          current={curIdx >= 0 ? curIdx : live.items.length}
        />
      )}
      {live.items.map((it, i) => {
        const d = exDef(it.ex)
        const allDone = it.sets.length > 0 && it.sets.every((s) => s.done)
        return (
          <div key={i} className={`card str-item ${i === curIdx ? 'cur' : ''} ${allDone ? 'done-all' : ''}`}>
            <div className="str-head">
              {d && <Sketch {...sketchOf(d)} size={64} />}
              <span>
                <b>{it.name ?? d?.name ?? it.ex}</b>
                <span className="sub">
                  {it.note ?? d?.cue}
                  {d?.perSide && !/links|rechts/i.test(it.name ?? '') ? (it.timed ? ' · Sekunden je Seite' : ' · Wdh. je Seite') : ''}
                </span>
              </span>
              <button className="icon" onClick={() => setLive({ ...live, items: live.items.filter((_, j) => j !== i) })} aria-label="Übung entfernen">
                ✕
              </button>
            </div>
            <div className="str-sets">
              <span className="str-h">Satz</span>
              <span className="str-h">kg</span>
              <span className="str-h">{it.timed ? 'Sek.' : 'Wdh.'}</span>
              <span />
              {it.sets.map((s, k) => (
                <SetRow key={k} n={k + 1} s={s} timed={it.timed} onChange={(ns) => upd(i, { ...it, sets: it.sets.map((x, j) => (j === k ? ns : x)) })} onToggle={() => toggle(i, k)} />
              ))}
            </div>
            <div className="str-actions">
              <button className="btn small" onClick={() => upd(i, { ...it, sets: [...it.sets, { ...(it.sets.at(-1) ?? (it.timed ? { sec: d?.sec } : { reps: d?.reps })), done: false }] })}>
                ＋ Satz
              </button>
              {it.sets.length > 0 && (
                <button className="btn small" onClick={() => upd(i, { ...it, sets: it.sets.slice(0, -1) })}>
                  − Satz
                </button>
              )}
            </div>
          </div>
        )
      })}
      {live.core?.map((c, i) => {
        const r = timedRoutine(c.id, config)
        if (!r) return null
        return (
          <div key={`core${i}`} className="card str-item">
            <div className="str-head">
              <span>
                <b>{r.kind === 'core' ? '💪' : '🧘'} {r.name}</b>
                <span className="sub">
                  {c.done}/{r.items.length} Übungen · {r.items[0].sec}/{r.restSec} s{c.done === r.items.length ? ' · komplett ✓' : ''}
                </span>
              </span>
              <button className="icon" onClick={() => setLive({ ...live, core: live.core!.filter((_, j) => j !== i) })} aria-label="Routinen-Block entfernen">
                ✕
              </button>
            </div>
            <SketchStrip r={r} max={10} />
          </div>
        )
      })}
      <button className="btn" onClick={() => setPicker(true)}>
        ＋ Übung
      </button>
      <button className="btn" onClick={() => setRoutinePicker(true)}>
        ＋ Routine
      </button>
      <div className="trk-label">Pause nach jedem Satz</div>
      <div className="trk-chips">
        {[60, 90, 120, 180, 240].map((s) => (
          <button key={s} className={live.restSec === s ? 'on' : ''} onClick={() => setLive({ ...live, restSec: s })}>
            {s >= 60 ? `${s / 60} min`.replace('.5', ',5') : `${s} s`}
          </button>
        ))}
      </div>
      <button className="trk-save" disabled={!live.items.some((x) => x.sets.some((s) => s.done)) && !live.core?.some((c) => c.done > 0)} onClick={() => setFinish(true)}>
        ■ Training beenden
      </button>
      {live.items.length > 0 &&
        (saveAs === null ? (
          <button className="btn" onClick={() => (setSaveAs(live.title && live.title !== 'Krafttraining' ? live.title : ''), setSavedMsg(''))}>
            💾 Als Routine speichern
          </button>
        ) : (
          <div className="card save-as">
            <label>
              Name der Routine
              <input autoFocus value={saveAs} placeholder="z.B. Oberkörper A" onChange={(e) => setSaveAs(e.target.value)} />
            </label>
            <div className="row">
              <button
                className="btn primary"
                disabled={!saveAs.trim()}
                onClick={async () => {
                  const name = saveAs.trim()
                  const items = live.items.map((x) => ({ ex: x.ex, ...(x.name ? { name: x.name } : {}), sets: x.sets.map((st) => ({ kg: st.kg, reps: st.reps, sec: st.sec })) }))
                  const same = own.find((r) => r.name.toLowerCase() === name.toLowerCase())
                  const list = same ? own.map((r) => (r.id === same.id ? { ...r, name, items } : r)) : [...own, { id: newId(), name, items }]
                  await saveConfig({ ...config, strengthRoutines: list })
                  setSaveAs(null)
                  setSavedMsg(same ? `Routine „${name}“ aktualisiert.` : `Routine „${name}“ gespeichert.`)
                }}
              >
                Speichern
              </button>
              <button className="btn" onClick={() => setSaveAs(null)}>
                Abbrechen
              </button>
            </div>
          </div>
        ))}
      {savedMsg && <p className="hint">{savedMsg}</p>}
      <button className="btn" onClick={() => confirmDiscard() && setLive(null)}>
        Verwerfen
      </button>
      {live.restUntil && restLeft > 0 && (
        <div className="rest-bar">
          <span>Pause</span>
          <b>{`${Math.floor(restLeft / 60)}:${String(restLeft % 60).padStart(2, '0')}`}</b>
          <button onClick={() => setLive({ ...live, restUntil: (live.restUntil ?? 0) + 30000 })}>+30 s</button>
          <button onClick={() => setLive({ ...live, restUntil: undefined })}>⏭</button>
          {cur && (
            <span className="rest-next">
              Als Nächstes: <b>{nameOf(cur)}</b> · Satz {curSet + 1}/{cur.sets.length}
              {cur.sets[curSet]?.kg ? ` · ${cur.sets[curSet].kg} kg` : ''}
              {cur.sets[curSet]?.reps ? ` × ${cur.sets[curSet].reps}` : cur.sets[curSet]?.sec ? ` · ${cur.sets[curSet].sec} s` : ''}
            </span>
          )}
        </div>
      )}
      {routinePicker && (
        <RoutinePicker
          own={own}
          timed={[...CORE_ROUTINES, ...DEFAULT_ROUTINES, ...(config.mobilityRoutines ?? [])]}
          onStrength={(r) => {
            setLive({ ...live, items: [...live.items, ...fromRoutine(r)], title: live.items.length || live.core?.length ? live.title : r.name })
            setRoutinePicker(false)
          }}
          onTimed={(r) => go(`routine/${r.id}?kraft=1`)}
          onClose={() => setRoutinePicker(false)}
        />
      )}
      {picker && (
        <Picker
          onPick={(id) => {
            const d = exDef(id)
            setLive({ ...live, items: [...live.items, withTime({ ex: id, sets: Array.from({ length: d?.sets ?? 3 }, () => ({ ...(d?.hold ? { sec: d.sec } : { reps: d?.reps }), done: false })) })] })
            setPicker(false)
          }}
          onClose={() => setPicker(false)}
        />
      )}
    </div>
  )
}

// Kein window.confirm (blockiert Timer/Wake-Lock nicht, aber stört auf iOS): zweimal tippen
let discardArmed = 0
function confirmDiscard(text = 'Nochmals tippen zum Verwerfen') {
  if (Date.now() - discardArmed < 3000) return true
  discardArmed = Date.now()
  alertHint(text)
  return false
}
function alertHint(text: string) {
  const el = document.createElement('div')
  el.className = 'toast'
  el.textContent = text
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 2500)
}

function SetRow({ n, s, timed, onChange, onToggle }: { n: number; s: LiveSet; timed?: boolean; onChange: (s: LiveSet) => void; onToggle: () => void }) {
  const num = (v: string) => (v === '' ? undefined : Number(v.replace(',', '.')))
  return (
    <>
      <span className="str-n">{n}</span>
      <input className="kg-in" type="number" inputMode="decimal" step="0.5" value={s.kg ?? ''} placeholder="0" onChange={(e) => onChange({ ...s, kg: num(e.target.value) })} />
      <input className="kg-in" type="number" inputMode="numeric" aria-label={timed ? 'Sekunden' : 'Wiederholungen'} value={(timed ? s.sec : s.reps) ?? ''} placeholder="–" onChange={(e) => onChange({ ...s, [timed ? 'sec' : 'reps']: num(e.target.value) })} />
      <button className={`str-check ${s.done ? 'on' : ''}`} onClick={onToggle} aria-label={s.done ? 'Satz offen' : 'Satz erledigt'}>
        ✓
      </button>
    </>
  )
}

/** Routine ins laufende Training: Kraft-Routinen bringen ihre Übungen mit, Timer-Routinen laufen als Block. */
function RoutinePicker({
  own,
  timed,
  onStrength,
  onTimed,
  onClose,
}: {
  own: StrengthRoutine[]
  timed: TimedRoutine[]
  onStrength: (r: StrengthRoutine) => void
  onTimed: (r: TimedRoutine) => void
  onClose: () => void
}) {
  const group = (label: string, list: TimedRoutine[]) =>
    list.length > 0 && (
      <>
        <div className="trk-label">{label}</div>
        {list.map((r) => (
          <button key={r.id} className="card routine-card" onClick={() => onTimed(r)}>
            <span className="routine-head">
              <b>{r.name}</b>
              <span className="muted">
                {fmtSec(routineSec(r))} · {r.items.length} Übungen · mit Timer
              </span>
            </span>
            <SketchStrip r={r} />
          </button>
        ))}
      </>
    )
  return (
    <div className="sheet" onClick={onClose}>
      <div className="sheet-body" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <b>Routine hinzufügen</b>
          <button className="icon" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="trk-label">Krafttraining</div>
        {own.length === 0 && <p className="hint">Noch keine gespeichert. Im Training „Als Routine speichern“ tippen.</p>}
        {own.map((r) => (
          <button key={r.id} className="card routine-card" onClick={() => onStrength(r)}>
            <span className="routine-head">
              <b>{r.name}</b>
              <span className="muted">
                {r.items.length} Übungen · {r.items.reduce((a, x) => a + x.sets.length, 0)} Sätze
              </span>
            </span>
            <span className="sketch-strip">
              {[...new Set(r.items.map((x) => x.ex))].slice(0, 7).map((id) => {
                const d = exDef(id)
                return d ? <Sketch key={id} {...sketchOf(d)} size={44} /> : null
              })}
            </span>
          </button>
        ))}
        {group('Rumpf', timed.filter((r) => r.kind === 'core'))}
        {group('Mobilität & Dehnen', timed.filter((r) => r.kind !== 'core'))}
      </div>
    </div>
  )
}

function Picker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const [cat, setCat] = useState<ExCat>('strength')
  return (
    <div className="sheet" onClick={onClose}>
      <div className="sheet-body" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <b>Übung wählen</b>
          <button className="icon" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="trk-chips">
          {(['strength', 'core', 'knee', 'ankle'] as ExCat[]).map((c) => (
            <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
              {EX_CAT_LABEL[c]}
            </button>
          ))}
        </div>
        <div className="ex-grid small">
          {EXERCISES.filter((e) => e.cat === cat).map((e) => (
            <button key={e.id} className="ex-tile" onClick={() => onPick(e.id)}>
              <Sketch {...sketchOf(e)} size={80} />
              <b>{e.name}</b>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function Finish({
  live,
  min,
  onBack,
  onSaved,
  save,
  plan,
  config,
}: {
  config: AppConfig
  live: LiveStrength
  min: number
  onBack: () => void
  onSaved: () => void
  save: (s: Session, prev?: Session) => Promise<void>
  plan?: Session
}) {
  const [pain, setPain] = useState<Pain>({})
  const [rpe, setRpe] = useState<number>()
  const [notes, setNotes] = useState('')
  const [strava, setStrava] = useState<boolean | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const exercises: Exercise[] = live.items
    .map((it) => {
      const d = exDef(it.ex)
      const done = it.sets.filter((s) => s.done)
      const kgs = [...new Set(done.map((s) => s.kg ?? 0))]
      const reps = [...new Set(done.map((s) => (it.timed ? s.sec : s.reps) ?? 0))]
      const same = reps.length === 1 && reps[0] ? reps[0] : undefined
      return {
        name: it.name ?? d?.name ?? it.ex,
        code: d ? it.ex : undefined,
        stravaType: d?.strava,
        sets: done.length,
        ...(it.timed ? { durationSec: same } : { reps: same }),
        load: kgs.length === 1 ? (kgs[0] ? `${kgs[0]} kg` : undefined) : `${Math.min(...kgs)}–${Math.max(...kgs)} kg`,
        setsDetail: done.map((s) => (it.timed ? { kg: s.kg, sec: s.sec } : { kg: s.kg, reps: s.reps })),
        done: done.length > 0,
      }
    })
    .filter((e) => e.sets > 0)
  for (const c of live.core ?? []) {
    const r = timedRoutine(c.id, config)
    r?.items.forEach((x, i) => {
      const e = loggedExercise(x, i, c.log ?? fullLog(r, c.done))
      if (e.done) exercises.push({ ...e, name: `${e.name} (${r.name})` })
    })
  }
  const coreNames = (live.core ?? []).map((c) => timedRoutine(c.id, config)?.name).filter(Boolean)
  const vol = live.items.reduce((a, it) => a + it.sets.filter((s) => s.done).reduce((b, s) => b + (s.kg ?? 0) * (s.reps ?? 0), 0), 0)

  const submit = async () => {
    setBusy(true)
    setErr('')
    const start = new Date(live.startedAt)
    const s: Session = {
      ...(plan ?? {}),
      id: plan?.id ?? newId(),
      date: today(),
      time: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
      section: plan?.section ?? 'climbing',
      type: plan?.type ?? 'strength',
      status: 'done',
      title: plan?.title ?? (live.items.length ? [live.title ?? 'Krafttraining', ...coreNames].join(' + ') : coreNames.join(' + ')),
      durationMin: min,
      rpe,
      source: plan?.source ?? 'app',
      exercises: exercises.map((e) => Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined)) as unknown as Exercise),
    }
    Object.assign(s, painOrNone(pain))
    if (notes) s.notes = [plan?.notes, notes].filter(Boolean).join('\n')
    if (strava !== undefined) s.strava = strava
    try {
      await save(s, plan)
      onSaved()
      go(`s/${encodeURIComponent(s.id)}`)
    } catch (e) {
      setErr(String(e))
      setBusy(false)
    }
  }
  return (
    <div className="page tracker">
      <div className="trk-head">
        <b>Training beendet</b>
        <span className="trk-clock">{fmtDuration(min)}</span>
      </div>
      <div className="trk-kpis">
        <div>
          <b>{exercises.filter((e) => e.setsDetail).length + coreNames.length}</b>
          <span>Übungen</span>
        </div>
        <div>
          <b>{exercises.filter((e) => e.setsDetail).reduce((a, e) => a + (e.sets ?? 0), 0)}</b>
          <span>Sätze</span>
        </div>
        <div>
          <b>{Math.round(vol).toLocaleString('de-CH')}</b>
          <span>kg bewegt</span>
        </div>
      </div>
      {exercises
        .filter((e) => e.setsDetail)
        .map((e) => (
          <div key={e.name} className="muted">
            {e.name}: {e.setsDetail?.map(setText).join(', ')}
          </div>
        ))}
      {coreNames.length > 0 && <div className="muted">Routinen: {coreNames.join(', ')}</div>}
      <RpeInput value={rpe} onChange={setRpe} />
      <PainInput areas={painAreas(plan ?? { id: '', title: '', type: 'strength' })} value={pain} onChange={setPain} />
      <label>
        Notiz (optional)
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <StravaChoice s={{ ...(plan ?? { id: '', date: '', section: 'climbing', type: 'strength', status: 'done', title: '' }), strava }} onChange={setStrava} />
      {err && <p className="error">{err}</p>}
      <button className="trk-save" disabled={busy} onClick={submit}>
        {busy ? 'Speichere …' : '✓ Training speichern'}
      </button>
      <button className="btn" onClick={onBack}>
        ▶ Training fortsetzen
      </button>
    </div>
  )
}
