import { NoteField } from '../components/NoteField'
import { RpeInput } from '../components/Rating'
import { PainInput, PainScale, painAreas, painOrNone } from '../components/PainInput'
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
import { dayLabel, fmtDuration, shortDate, today } from '../lib/dates'
import { setText, setsText } from '../lib/exerciseLog'
import { withoutShort, splitNotes } from '../lib/planText'
import { useWakeLock } from '../lib/progressor'
import { groupsOf, lastComment, lastTime, nextSet, restAfter, type OrderItem, type SetPos } from '../lib/sets'
import { beep, unlockSound } from '../lib/sound'
import { useTrainingMode } from '../lib/training'
import { shortName, suggestWarmup, type LiveItem, type LiveSet } from '../lib/workout'
import { AnimatedSketch } from '../components/SketchAnim'
import { LastComment } from '../components/LastComment'
import { Pace } from '../components/Pace'
import { useUndo } from '../components/Undo'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import type { AppConfig, Exercise, Session, StrengthRoutine } from '../lib/types'

// Krafttraining live erfassen: Übungen mit Skizze, Sätze mit kg und Wiederholungen, Pausen-Timer.

interface LiveStrength {
  startedAt: number
  endedAt?: number // auf «Beenden» getippt: ab hier zählt die Zeit nicht mehr
  short?: boolean // Kurzfassung
  items: LiveItem[]
  restSec: number
  restUntil?: number
  core?: { id: string; done: number; sec: number; log?: WorkLog[] }[] // Routinen-Blöcke mit Timer (Rumpf, Mobilität, Dehnen)
  planId?: string // gestartet aus einer geplanten Einheit: diese wird beim Speichern erledigt
  title?: string
  ask?: number // Übung, zu der die Frage nach der Reserve offen ist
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

const itemName = (x: LiveItem) => x.name ?? exDef(x.ex)?.name ?? x.ex
const order = (items: LiveItem[]): OrderItem[] => items.map((x) => ({ name: itemName(x), group: x.group, skipped: x.skipped, sets: x.sets }))
/** Übung aus der Bibliothek, mit dem Gewicht vom letzten Mal. */
const fromLibrary = (id: string, sessions: Session[]): LiveItem => {
  const d = exDef(id)
  const last = lastTime(sessions, { name: d?.name ?? id, code: id })
  return withTime({
    ex: id,
    ...(last ? { last } : {}),
    sets: Array.from({ length: d?.sets ?? 3 }, (_, k) => ({ ...(d?.hold ? { sec: d.sec } : { reps: d?.reps }), kg: (last?.sets[k] ?? last?.sets.at(-1))?.kg, done: false })),
  })
}
const LIST = 'ta-kraft-liste'

/** Letzte Krafteinheit mit erfassten Übungen aus der Bibliothek (für "Wie letztes Mal"). */
function lastItems(sessions: Session[]): { date: string; items: LiveItem[] } | undefined {
  const last = sessions
    .filter((s) => s.type === 'strength' && s.status === 'done' && s.exercises?.some((e) => e.setsDetail?.length && e.code))
    .sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')))[0]
  const items = last?.exercises
    ?.filter((e) => e.code && exDef(e.code))
    .map((e) => withTime({ ex: e.code!, sets: (e.setsDetail ?? []).map((x) => ({ ...x, done: false })) }))
  return items && { date: last.date, items }
}

export function StrengthLog() {
  const { sessions, save, get, config, saveConfig } = useStore()
  const [live, setLiveState] = useState<LiveStrength | null>(load)
  const [picker, setPicker] = useState(false)
  const [routinePicker, setRoutinePicker] = useState(false)
  const [saveAs, setSaveAs] = useState<string | null>(null)
  const [savedMsg, setSavedMsg] = useState('')
  const own = config.strengthRoutines ?? []
  const [list, setListState] = useState(() => localStorage.getItem(LIST) === '1')
  const setList = (v: boolean) => (setListState(v), safeSet(LIST, v ? '1' : '0'))
  const [menu, setMenu] = useState<number | null>(null)
  const [hurts, setHurts] = useState<number | null>(null)
  const [replace, setReplace] = useState<number | null>(null)
  const undo = useUndo()
  const training = !!live && !live.endedAt
  useWakeLock(training)
  useTrainingMode(training)
  const [now, setNow] = useState(() => Date.now())
  const latest = useRef(live)
  const setLive = (l: LiveStrength | null) => {
    latest.current = l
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
  const next = live ? nextSet(order(live.items)) : undefined
  const curKey = next?.i ?? -1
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
        {prev && prev.items.length > 0 && (
          <button className="btn" onClick={() => setLive({ startedAt: Date.now(), items: prev.items, restSec: 120 })}>
            ↻ Wie am {dayLabel(prev.date).split(', ')[1]}, {prev.items.length} {prev.items.length === 1 ? 'Übung' : 'Übungen'}
          </button>
        )}
        {prev && prev.items.length > 0 && (
          <details className="last-list">
            <summary>Welche Übungen?</summary>
            <ul>
              {prev.items.map((x, i) => (
                <li key={i}>
                  {itemName(x)} <span className="muted">{setsText(x.sets)}</span>
                </li>
              ))}
            </ul>
          </details>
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

  /** Rückgängig arbeitet auf dem neusten Stand, damit inzwischen Eingetragenes bleibt. */
  const change = (fn: (l: LiveStrength) => LiveStrength) => latest.current && setLive(fn(latest.current))
  const upd = (i: number, item: LiveItem) => setLive({ ...live, items: live.items.map((x, j) => (j === i ? item : x)) })
  const insert = <T,>(l: T[], at: number, x: T) => [...l.slice(0, at), x, ...l.slice(at)]
  const removeItem = (i: number) => {
    const gone = live.items[i]
    setLive({ ...live, items: live.items.filter((_, j) => j !== i) })
    undo.offer(`${itemName(gone)} entfernt`, () => change((l) => ({ ...l, items: insert(l.items, i, gone) })))
  }
  const removeSet = (i: number) => {
    const gone = live.items[i].sets.at(-1)!
    upd(i, { ...live.items[i], sets: live.items[i].sets.slice(0, -1) })
    if (gone.done) undo.offer('Erledigter Satz entfernt', () => change((l) => ({ ...l, items: l.items.map((x, j) => (j === i ? { ...x, sets: [...x.sets, gone] } : x)) })))
  }
  const skip = (i: number, skipped: boolean) => {
    upd(i, { ...live.items[i], skipped: skipped || undefined })
    if (skipped) undo.offer(`${itemName(live.items[i])} ausgelassen`, () => change((l) => ({ ...l, items: l.items.map((x, j) => (j === i ? { ...x, skipped: undefined } : x)) })))
  }
  /** Neuer Wert gilt auch für die folgenden offenen Sätze, die bisher gleich waren. */
  const setValue = (i: number, k: number, ns: LiveSet) => {
    const old = live.items[i].sets[k]
    const follow = (s: LiveSet) => ({ ...s, ...(s.kg === old.kg ? { kg: ns.kg } : {}), ...(s.reps === old.reps ? { reps: ns.reps } : {}), ...(s.sec === old.sec ? { sec: ns.sec } : {}) })
    upd(i, { ...live.items[i], sets: live.items[i].sets.map((x, j) => (j === k ? ns : j > k && !x.done && !old.warm ? follow(x) : x)) })
  }
  const end = (l = live) => setLive({ ...l, restUntil: undefined, endedAt: Date.now() })
  const toggle = (i: number, k: number) => {
    const item = live.items[i]
    const nowDone = !item.sets[k].done
    const cur = item.sets[k]
    // Abgehakter Satz: Gewicht und Wdh. in die folgenden, noch leeren Sätze übernehmen
    const sets = item.sets.map((s, j) =>
      j === k ? { ...s, done: nowDone } : nowDone && !cur.warm && j > k && !s.done ? { ...s, kg: s.kg ?? cur.kg, reps: s.reps ?? cur.reps, sec: s.sec ?? cur.sec } : s,
    )
    const l = { ...live, items: live.items.map((x, j) => (j === i ? { ...item, sets } : x)) }
    if (!nowDone) return setLive(l)
    // Nach dem letzten Satz einer Kraftübung nach der Reserve fragen: daraus folgt das Gewicht beim nächsten Mal
    if (!item.timed && !cur.warm && cur.kg && item.rir === undefined && sets.every((s) => s.done)) l.ask = i
    unlockSound() // Ton am Pausenende: iOS gibt ihn nur nach einer Berührung frei
    // Nach dem allerletzten Satz: keine Pause, direkt zum Abschluss
    if (!list && !nextSet(order(l.items))) return end(l)
    setLive({ ...l, restUntil: restAfter(order(l.items), { i, k }) ? Date.now() + (cur.warm ? Math.min(60, live.restSec) : live.restSec) * 1000 : undefined })
  }
  const answer = (i: number, rir?: number) => setLive({ ...live, ask: undefined, items: live.items.map((x, j) => (j === i && rir !== undefined ? { ...x, rir } : x)) })
  const askCard = live.ask !== undefined && live.items[live.ask] && <Reserve name={shortName(itemName(live.items[live.ask]))} onAnswer={(rir) => answer(live.ask!, rir)} />
  const mins = Math.max(1, Math.round(((live.endedAt ?? now) - live.startedAt) / 60000))
  const curIdx = next?.i ?? -1
  const cur = next && live.items[next.i]
  const plan = live.planId ? get(live.planId) : undefined
  const anyDone = live.items.some((x) => x.sets.some((s) => s.done)) || !!live.core?.some((c) => c.done > 0)
  const rules = plan && withoutShort(splitNotes(plan.notes, plan.exercises ?? []).general)

  if (live.endedAt) return <Finish ask={askCard} live={live} min={mins} onBack={() => setLive({ ...live, endedAt: undefined })} onSaved={() => setLive(null)} save={save} plan={plan} config={config} />

  const overlays = (
    <>
      {undo.bar}
      {menu !== null && live.items[menu] && (
        <Sheet title={itemName(live.items[menu])} onClose={() => setMenu(null)}>
          <button className="btn" onClick={() => (skip(menu, !live.items[menu].skipped), setMenu(null))}>
            {live.items[menu].skipped ? 'Doch machen' : 'Heute auslassen'}
          </button>
          <button className="btn" onClick={() => (setReplace(menu), setMenu(null))}>
            Durch andere Übung ersetzen
          </button>
          <button className="btn" onClick={() => (setHurts(menu), setMenu(null))}>
            Schmerzt
          </button>
          <button className="btn danger" onClick={() => (removeItem(menu), setMenu(null))}>
            Übung entfernen
          </button>
        </Sheet>
      )}
      {hurts !== null && live.items[hurts] && (
        <Sheet title={itemName(live.items[hurts])} onClose={() => setHurts(null)}>
          <PainScale label="Schmerz bei dieser Übung" value={live.items[hurts].pain} onChange={(pain) => upd(hurts, { ...live.items[hurts], pain })} />
          <div className="row2">
            <button className="btn" onClick={() => (skip(hurts, true), setHurts(null))}>
              Übung auslassen
            </button>
            <button className="btn primary" onClick={() => setHurts(null)}>
              Weitermachen
            </button>
          </div>
        </Sheet>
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
      {(picker || replace !== null) && (
        <Picker
          onPick={(id) => {
            const item = fromLibrary(id, sessions)
            if (replace !== null) upd(replace, { ...item, ...(live.items[replace].group ? { group: live.items[replace].group } : {}) })
            else setLive({ ...live, items: [...live.items, item] })
            setPicker(false)
            setReplace(null)
          }}
          onClose={() => (setPicker(false), setReplace(null))}
        />
      )}
    </>
  )
  const head = (
    <>
      <div className="trk-head">
        <button className="trk-back" onClick={() => go('heute')} aria-label="Zurück, Training läuft weiter">
          ‹
        </button>
        <b>
          {live.planId ? '📋' : '🏋️'} {live.title ?? 'Krafttraining'}
          {live.short && <small> · Kurzfassung</small>}
        </b>
        <span className="trk-clock">{fmtDuration(mins)}</span>
        {live.items.length > 0 && (
          <button className="btn small" onClick={() => setList(!list)}>
            {list ? 'Satz' : 'Liste'}
          </button>
        )}
      </div>
      {live.items.length > 0 && (
        <WorkoutProgress
          items={live.items.map((x) => ({ label: itemName(x), total: x.sets.length, done: x.skipped ? x.sets.length : x.sets.filter((s) => s.done).length }))}
          current={curIdx >= 0 ? curIdx : live.items.length}
        />
      )}
      {plan && <LastComment c={lastComment(sessions, plan)} />}
    </>
  )

  if (!list && next && cur)
    return (
      <div className="page tracker strength focus">
        {head}
        {askCard}
        <SetFocus
          key={next.i}
          live={live}
          pos={next}
          restLeft={restLeft}
          onRest={(restUntil) => setLive({ ...live, restUntil })}
          onChange={(ns) => setValue(next.i, next.k, ns)}
          onDone={() => toggle(next.i, next.k)}
          onHurts={() => setHurts(next.i)}
          onSkip={() => skip(next.i, true)}
          onMenu={() => setMenu(next.i)}
          warmup={suggestWarmup(live.items, next.i)}
          onWarmup={(sets) => upd(next.i, sets.length ? { ...cur, sets: [...sets, ...cur.sets] } : { ...cur, noWarm: true })}
        />
        {rules && (
          <details className="card plan-card">
            <summary>Hinweise zum Training</summary>
            <p className="plan-rules">{rules}</p>
          </details>
        )}
        <button className="btn trk-end" onClick={() => (anyDone ? end() : alertHint('Noch kein Satz erledigt'))}>
          Training beenden
        </button>
        {overlays}
      </div>
    )

  return (
    <div className="page tracker strength">
      {head}
      {askCard}
      {rules && <p className="plan-rules">{rules}</p>}
      {live.items.map((it, i) => {
        const d = exDef(it.ex)
        const allDone = it.sets.length > 0 && it.sets.every((s) => s.done)
        return (
          <div key={i} className={`card str-item ${i === curIdx ? 'cur' : ''} ${allDone || it.skipped ? 'done-all' : ''}`}>
            <div className="str-head">
              {d && <Sketch {...sketchOf(d)} size={64} />}
              <span>
                <b>{it.name ?? d?.name ?? it.ex}</b>
                <span className="sub clamp3">
                  {[it.skipped && 'Ausgelassen', it.pain !== undefined && `Schmerz ${it.pain}/10`, partners(live.items, i) && 'im Wechsel', it.target && `Ziel ${it.target}`].filter(Boolean).map((t) => `${t} · `)}
                  {it.note ?? d?.cue}
                  {d?.perSide && !/links|rechts/i.test(it.name ?? '') ? (it.timed ? ' · Sekunden je Seite' : ' · Wdh. je Seite') : ''}
                </span>
              </span>
              <button className="icon" onClick={() => setMenu(i)} aria-label={`${itemName(it)}: Auslassen, Ersetzen, Entfernen`}>
                ⋯
              </button>
            </div>
            <div className="str-sets">
              <span className="str-h">Satz</span>
              <span className="str-h">kg</span>
              <span className="str-h">{it.timed ? 'Sek.' : 'Wdh.'}</span>
              <span />
              {it.sets.map((s, k) => (
                <SetRow key={k} n={s.warm ? 'W' : k + 1 - it.sets.filter((x) => x.warm).length} s={s} timed={it.timed} onChange={(ns) => setValue(i, k, ns)} onToggle={() => toggle(i, k)} />
              ))}
            </div>
            <div className="str-actions">
              <button className="btn small" onClick={() => upd(i, { ...it, sets: [...it.sets, { ...(it.sets.at(-1) ?? (it.timed ? { sec: d?.sec } : { reps: d?.reps })), done: false }] })}>
                ＋ Satz
              </button>
              {it.sets.length > 0 && (
                <button className="btn small" onClick={() => removeSet(i)}>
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
              <button
                className="icon"
                onClick={() => {
                  setLive({ ...live, core: live.core!.filter((_, j) => j !== i) })
                  undo.offer(`${r.name} entfernt`, () => change((l) => ({ ...l, core: insert(l.core ?? [], i, c) })))
                }}
                aria-label="Routinen-Block entfernen">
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
      <button className="trk-save" disabled={!anyDone} onClick={() => end()}>
        Training beenden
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
              Als Nächstes: <b>{itemName(cur)}</b> · Satz {next!.k + 1}/{cur.sets.length}
              {cur.sets[next!.k]?.kg ? ` · ${cur.sets[next!.k].kg} kg` : ''}
              {cur.sets[next!.k]?.reps ? ` × ${cur.sets[next!.k].reps}` : cur.sets[next!.k]?.sec ? ` · ${cur.sets[next!.k].sec} s` : ''}
            </span>
          )}
        </div>
      )}
      {overlays}
    </div>
  )
}


/** Übungen, mit denen sich diese abwechselt. */
const partners = (items: LiveItem[], i: number): string | undefined => {
  const g = groupsOf(order(items)).find((x) => x.includes(i))
  const others = g?.filter((j) => j !== i && !items[j].skipped) ?? []
  return others.length ? others.map((j) => itemName(items[j])).join(', ') : undefined
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="sheet" onClick={onClose}>
      <div className="sheet-body" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <b>{title}</b>
          <button className="icon" onClick={onClose} aria-label="Schliessen">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Ein Satz pro Bildschirm: grosse Tasten, letzter Wert, Pause darüber. */
function SetFocus({
  live,
  pos,
  restLeft,
  onRest,
  onChange,
  onDone,
  onHurts,
  onSkip,
  onMenu,
  warmup,
  onWarmup,
}: {
  live: LiveStrength
  pos: SetPos
  restLeft: number
  onRest: (until: number | undefined) => void
  onChange: (s: LiveSet) => void
  onDone: () => void
  onHurts: () => void
  onSkip: () => void
  onMenu: () => void
  warmup: LiveSet[]
  onWarmup: (sets: LiveSet[]) => void
}) {
  const it = live.items[pos.i]
  const s = it.sets[pos.k]
  const d = exDef(it.ex)
  const warm = it.sets.filter((x) => x.warm).length
  const other = partners(live.items, pos.i)
  const rhythm = it.rhythm ?? d?.rhythm
  const resting = !!live.restUntil && restLeft > 0
  const perSide = (d?.perSide || /\b(pro|je) Seite\b/i.test(itemName(it))) && !/links|rechts/i.test(itemName(it))
  const kgStep = Math.abs(s.kg ?? 0) >= 10 || !s.kg ? 2.5 : 0.5
  const addKg = (sign: 1 | -1) => {
    const kg = (s.kg ?? 0) + sign * kgStep
    onChange({ ...s, kg: (s.kg ?? 0) >= 0 ? Math.max(0, kg) : kg })
  }
  const key = it.timed ? 'sec' : 'reps'
  const amount = s[key]
  return (
    <>
      <div className={`focus-rest ${resting ? 'on' : ''}`}>
        {resting ? (
          <>
            <span>Pause</span>
            <b>{`${Math.floor(restLeft / 60)}:${String(restLeft % 60).padStart(2, '0')}`}</b>
            <button onClick={() => onRest((live.restUntil ?? 0) + 30000)}>+30 s</button>
            <button onClick={() => onRest(undefined)}>Überspringen</button>
          </>
        ) : null}
      </div>
      <div className="card focus-card">
        <div className="focus-ex">
          {d && <AnimatedSketch still {...sketchOf(d)} size={112} />}
          <div>
            {resting && <span className="next-tag">Als Nächstes</span>}
            <h2 lang="de">{shortName(itemName(it))}</h2>
            <span className="focus-set">
              {s.warm ? `Aufwärmsatz ${pos.k + 1} von ${warm}` : `Satz ${pos.k + 1 - warm} von ${it.sets.length - warm}`}
              {perSide ? ', je Seite' : ''}
            </span>
          </div>
          <button className="icon" onClick={onMenu} aria-label="Übung auslassen, ersetzen oder entfernen">
            ⋯
          </button>
        </div>
        {other && <p className="focus-line">Im Wechsel mit {other}</p>}
        {it.target && (
          <p className="focus-line">
            Ziel: <b>{it.target}</b>
          </p>
        )}
        {it.last && it.last.sets.length > 0 && (
          <p className="focus-line">
            Letztes Mal ({shortDate(it.last.date)}): <b>{setsText(it.last.sets)}</b>
            {it.last.rir !== undefined && (it.last.rir >= 3 ? ', noch drei oder mehr in Reserve' : it.last.rir === 0 ? ', nichts mehr in Reserve' : `, ${it.last.rir} in Reserve`)}
          </p>
        )}
        {warmup.length > 0 && !resting && (
          <div className="warmup">
            <span>
              Zuerst aufwärmen: <b>{warmup.map((x) => `${String(x.kg).replace('.', ',')} kg × ${x.reps}`).join(', ')}</b>
            </span>
            <div className="row2">
              <button className="btn" onClick={() => onWarmup(warmup)}>
                Dazunehmen
              </button>
              <button className="btn" onClick={() => onWarmup([])}>
                Ohne
              </button>
            </div>
          </div>
        )}
        {it.pain !== undefined && <p className="focus-line warn">Schmerz {it.pain}/10 eingetragen</p>}
        <Stepper label="kg" value={s.kg} onChange={(kg) => onChange({ ...s, kg })} onStep={addKg} />
        <Stepper
          label={it.timed ? 'Sekunden' : 'Wiederholungen'}
          value={amount}
          onChange={(v) => onChange({ ...s, [key]: v })}
          onStep={(sign) => onChange({ ...s, [key]: Math.max(0, (amount ?? 0) + sign * (it.timed ? 5 : 1)) })}
        />
        {rhythm ? (
          <Pace key={`${pos.i}-${pos.k}`} rhythm={rhythm} rounds={it.timed ? Math.max(1, Math.round((amount ?? 0) / rhythm.reduce((a, b) => a + b.sec, 0))) : Math.max(1, amount ?? 1)} label={`Takt: ${rhythm.map((b) => `${b.sec} s ${b.text}`).join(', ')}`} />
        ) : it.timed && amount ? (
          <Pace key={`${pos.i}-${pos.k}`} rhythm={[{ text: 'Halten', sec: amount }]} rounds={1} label={`Timer ${amount} s`} />
        ) : null}
        <button className="trk-save focus-done" onClick={onDone}>
          Satz fertig
        </button>
        <div className="row2">
          <button className="btn" onClick={onHurts}>
            Schmerzt
          </button>
          <button className="btn" onClick={onSkip}>
            Auslassen
          </button>
        </div>
        {(it.note ?? d?.cue) && <p className="focus-note">{it.note ?? d?.cue}</p>}
      </div>
    </>
  )
}

/** Reserve nach dem letzten Satz, überspringbar. */
function Reserve({ name, onAnswer }: { name: string; onAnswer: (rir?: number) => void }) {
  return (
    <div className="card reserve" role="group" aria-label="Wie viele Wiederholungen wären noch gegangen?">
      <span>
        <b>{name}:</b> Wie viele wären noch gegangen?
      </span>
      <div className="seg">
        {[0, 1, 2, 3].map((n) => (
          <button key={n} onClick={() => onAnswer(n)}>
            {n === 3 ? '3+' : n}
          </button>
        ))}
        <button onClick={() => onAnswer()}>weiss nicht</button>
      </div>
    </div>
  )
}

function Stepper({ label, value, onChange, onStep }: { label: string; value?: number; onChange: (v: number | undefined) => void; onStep: (sign: 1 | -1) => void }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button onClick={() => onStep(-1)} aria-label={`${label} weniger`}>
        −
      </button>
      <label>
        <NumInput value={value} label={label} onChange={onChange} />
        <span>{label}</span>
      </label>
      <button onClick={() => onStep(1)} aria-label={`${label} mehr`}>
        +
      </button>
    </div>
  )
}

/** Zahlenfeld, das «12,5» annimmt und beim Antippen den alten Wert markiert. */
function NumInput({ value, label, onChange }: { value?: number; label: string; onChange: (v: number | undefined) => void }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={text ?? value ?? ''}
      placeholder="0"
      onFocus={(e) => e.target.select()}
      onBlur={() => setText(null)}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        setText(e.target.value)
        if (t === '') onChange(undefined)
        else if (Number.isFinite(Number(t))) onChange(Number(t))
      }}
    />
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

function SetRow({ n, s, timed, onChange, onToggle }: { n: number | string; s: LiveSet; timed?: boolean; onChange: (s: LiveSet) => void; onToggle: () => void }) {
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
  ask,
  live,
  min,
  onBack,
  onSaved,
  save,
  plan,
  config,
}: {
  ask: React.ReactNode
  config: AppConfig
  live: LiveStrength
  min: number
  onBack: () => void
  onSaved: () => void
  save: (s: Session, prev?: Session) => Promise<void>
  plan?: Session
}) {
  const [share, setShare] = useState(false)
  const [pain, setPain] = useState<Pain>({})
  const [rpe, setRpe] = useState<number>()
  const [notes, setNotes] = useState('')
  const [strava, setStrava] = useState<boolean | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const exercises: Exercise[] = live.items
    .map((it) => {
      const d = exDef(it.ex)
      const done = it.sets.filter((s) => s.done && !s.warm)
      const warmup = it.sets.filter((s) => s.done && s.warm).map((s) => ({ kg: s.kg, reps: s.reps }))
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
        pain: it.pain,
        warmup: warmup.length ? warmup : undefined,
        rir: it.rir,
        group: it.group,
      }
    })
    .filter((e) => e.sets > 0 || e.pain !== undefined) // wegen Schmerz Ausgelassenes bleibt stehen
    .map(({ setsDetail, load, ...e }) => (e.sets ? { ...e, load, setsDetail } : { ...e, sets: undefined }))
  for (const c of live.core ?? []) {
    const r = timedRoutine(c.id, config)
    r?.items.forEach((x, i) => {
      const e = loggedExercise(x, i, c.log ?? fullLog(r, c.done))
      if (e.done) exercises.push({ ...e, name: `${e.name} (${r.name})` })
    })
  }
  const coreNames = (live.core ?? []).map((c) => timedRoutine(c.id, config)?.name).filter(Boolean)
  const vol = live.items.reduce((a, it) => a + it.sets.filter((s) => s.done && !s.warm).reduce((b, s) => b + (s.kg ?? 0) * (s.reps ?? 0), 0), 0)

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
    if (notes.trim()) s.comment = notes.trim()
    if (notes.trim() && share) s.stravaNote = true
    delete s.short
    if (live.short) s.shortened = true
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
      {ask}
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
            {e.pain !== undefined && ` (Schmerz ${e.pain}/10)`}
          </div>
        ))}
      {coreNames.length > 0 && <div className="muted">Routinen: {coreNames.join(', ')}</div>}
      <RpeInput value={rpe} onChange={setRpe} />
      <PainInput areas={painAreas(plan ?? { id: '', title: '', type: 'strength' })} value={pain} onChange={setPain} />
      <NoteField value={notes} onChange={setNotes} share={share} onShare={setShare} />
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
