import { NoteField } from '../components/NoteField'
import { useTrainingMode } from '../lib/training'
import { RpeInput } from '../components/Rating'
import { safeSet } from '../lib/idb'
import { useEffect, useRef, useState } from 'react'
import { StravaChoice } from '../components/StravaChoice'
import { EXERCISES, EX_CAT_LABEL, MOB_SIDE_SEC, exDef, sketchOf, type ExCat } from '../lib/exercises'
import { Sketch } from '../components/Sketch'
import { WorkoutProgress } from '../components/WorkoutProgress'
import { fmtDuration, today } from '../lib/dates'
import { liveChanged } from '../lib/live'
import { beep, useWakeLock } from '../lib/progressor'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import type { Exercise, Session } from '../lib/types'

// Mobilität & Dehnen ad hoc aufzeichnen (wie das Krafttraining-Log): Übungen frei wählen,
// pro Durchgang Haltezeit eintragen und abhaken, optional mit Countdown (je Seite rechts, dann links).

interface LiveSet {
  sec: number
  done: boolean
}
interface LiveItem {
  ex: string
  sets: LiveSet[]
}
type Phase = 'hold' | 'right' | 'switch' | 'left'
interface Hold {
  i: number
  k: number
  phase: Phase
  endAt: number
  pausedLeft?: number
}
interface LiveMobility {
  startedAt: number
  items: LiveItem[]
  hold?: Hold
}

export const MOBIL_KEY = 'ta-live-mobil'
const load = (): LiveMobility | null => {
  try {
    return JSON.parse(localStorage.getItem(MOBIL_KEY) ?? 'null')
  } catch {
    return null
  }
}
const CATS: ExCat[] = ['mobility', 'stretch']
const defSec = (id: string) => exDef(id)?.sec ?? 45
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`

/** Letzte Mobilitäts-/Dehneinheit mit Übungen aus der Bibliothek (für "Wie letztes Mal"). */
function lastItems(sessions: Session[]): LiveItem[] | undefined {
  const isMob = (e: Exercise) => !!e.code && CATS.includes(exDef(e.code)?.cat as ExCat)
  const last = sessions
    .filter((s) => s.section === 'health' && s.status === 'done' && s.exercises?.some(isMob))
    .sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')))[0]
  return last?.exercises?.filter(isMob).map((e) => {
    const per = exDef(e.code!)?.perSide ? 2 : 1
    const n = Math.max(1, Math.round((e.sets ?? per) / per))
    return { ex: e.code!, sets: Array.from({ length: n }, () => ({ sec: e.durationSec ?? defSec(e.code!), done: false })) }
  })
}

export function MobilityLog() {
  const { sessions, save } = useStore()
  const [live, setLiveState] = useState<LiveMobility | null>(load)
  const [picker, setPicker] = useState(false)
  const [finish, setFinish] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  useTrainingMode(!!live && !finish)
  useWakeLock(!!live?.hold && live.hold.pausedLeft === undefined)
  const setLive = (l: LiveMobility | null) => {
    const was = !!localStorage.getItem(MOBIL_KEY)
    setLiveState(l)
    if (l) safeSet(MOBIL_KEY, JSON.stringify(l))
    else localStorage.removeItem(MOBIL_KEY)
    if (was !== !!l) liveChanged()
  }
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [])

  const hold = live?.hold
  const left = hold ? (hold.pausedLeft ?? Math.ceil((hold.endAt - now) / 1000)) : 0
  // Countdown abgelaufen: nächste Phase (rechts -> Wechsel -> links) bzw. Durchgang abhaken
  useEffect(() => {
    if (!live || !hold || hold.pausedLeft !== undefined || left > 0) return
    const sec = live.items[hold.i]?.sets[hold.k]?.sec ?? 0
    if (hold.phase === 'right') {
      beep(660, 200)
      setLive({ ...live, hold: { ...hold, phase: 'switch', endAt: Date.now() + MOB_SIDE_SEC * 1000 } })
    } else if (hold.phase === 'switch') {
      beep(880, 150)
      setLive({ ...live, hold: { ...hold, phase: 'left', endAt: Date.now() + sec * 1000 } })
    } else {
      beep(990, 400)
      setLive(markDone(live, hold.i, hold.k, true))
    }
  })

  // Nach dem letzten Durchgang einer Übung zur nächsten scrollen
  const curIdx = live ? live.items.findIndex((x) => x.sets.some((s) => !s.done)) : -1
  const prevCur = useRef(curIdx)
  useEffect(() => {
    if (curIdx > prevCur.current) document.querySelector('.str-item.cur')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    prevCur.current = curIdx
  }, [curIdx])

  if (!live) {
    const prev = lastItems(sessions)
    return (
      <div className="page tracker">
        <h2>🧘 Freies Mobility-Training</h2>
        <p className="muted">
          Ohne feste Routine: Übungen wählen, Haltezeit pro Durchgang eintragen und abhaken. Mit ▶ läuft ein Countdown, bei Übungen je Seite erst
          rechts, dann links.
        </p>
        <button className="trk-save" onClick={() => (setLive({ startedAt: Date.now(), items: [] }), setPicker(true))}>
          ▶ Neues Training
        </button>
        {prev && prev.length > 0 && (
          <button className="btn" onClick={() => setLive({ startedAt: Date.now(), items: prev })}>
            ↻ Wie letztes Mal ({prev.map((p) => exDef(p.ex)?.name).join(', ')})
          </button>
        )}
      </div>
    )
  }

  const mins = Math.max(1, Math.round((now - live.startedAt) / 60000))
  if (finish) return <Finish live={live} min={mins} onBack={() => setFinish(false)} onSaved={() => setLive(null)} save={save} />

  const upd = (i: number, item: LiveItem) => setLive({ ...live, items: live.items.map((x, j) => (j === i ? item : x)) })
  const startHold = (i: number, k: number) => {
    const d = exDef(live.items[i].ex)
    const sec = live.items[i].sets[k].sec
    setLive({ ...live, hold: { i, k, phase: d?.perSide ? 'right' : 'hold', endAt: Date.now() + sec * 1000 } })
  }
  const holdItem = hold ? live.items[hold.i] : undefined
  const phaseLabel: Record<Phase, string> = { hold: 'Halten', right: 'Rechts', switch: 'Seite wechseln', left: 'Links' }

  return (
    <div className="page tracker strength">
      <div className="trk-head">
        <button className="trk-back" onClick={() => go('heute')} aria-label="Zurück, Training läuft weiter">
          ‹
        </button>
        <b>🧘 Mobility frei</b>
        <span className="trk-clock">{fmtDuration(mins)}</span>
      </div>
      {live.items.length > 0 && (
        <WorkoutProgress
          items={live.items.map((x) => ({ label: exDef(x.ex)?.name ?? x.ex, total: x.sets.length, done: x.sets.filter((s) => s.done).length }))}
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
                <b>{d?.name ?? it.ex}</b>
                <span className="sub">
                  {d?.cue}
                  {d?.perSide ? ' · Zeit je Seite' : ''}
                </span>
              </span>
              <button className="icon" onClick={() => setLive({ ...live, items: live.items.filter((_, j) => j !== i), hold: undefined })} aria-label="Übung entfernen">
                ✕
              </button>
            </div>
            <div className="str-sets mob-sets">
              <span className="str-h">Durchg.</span>
              <span className="str-h">Sekunden</span>
              <span className="str-h">Timer</span>
              <span />
              {it.sets.map((s, k) => {
                const running = hold?.i === i && hold.k === k
                return (
                  <SetRow
                    key={k}
                    n={k + 1}
                    s={s}
                    running={running}
                    onChange={(ns) => upd(i, { ...it, sets: it.sets.map((x, j) => (j === k ? ns : x)) })}
                    onStart={() => (running ? setLive({ ...live, hold: undefined }) : startHold(i, k))}
                    onToggle={() => setLive(markDone(live, i, k, !s.done))}
                  />
                )
              })}
            </div>
            <div className="str-actions">
              <button className="btn small" onClick={() => upd(i, { ...it, sets: [...it.sets, { sec: it.sets.at(-1)?.sec ?? defSec(it.ex), done: false }] })}>
                ＋ Durchgang
              </button>
              {it.sets.length > 0 && (
                <button className="btn small" onClick={() => setLive({ ...live, items: live.items.map((x, j) => (j === i ? { ...it, sets: it.sets.slice(0, -1) } : x)), hold: undefined })}>
                  − Durchgang
                </button>
              )}
            </div>
          </div>
        )
      })}
      <button className="btn" onClick={() => setPicker(true)}>
        ＋ Übung
      </button>
      <button className="trk-save" disabled={!live.items.some((x) => x.sets.some((s) => s.done))} onClick={() => setFinish(true)}>
        ■ Training beenden
      </button>
      <button className="btn" onClick={() => confirmDiscard() && setLive(null)}>
        Verwerfen
      </button>
      {hold && holdItem && (
        <div className={`rest-bar hold-bar ${hold.phase === 'switch' ? 'switch' : ''}`}>
          <span>
            {phaseLabel[hold.phase]}
            <span className="rest-next">{exDef(holdItem.ex)?.name}</span>
          </span>
          <b>{fmt(left)}</b>
          <button
            onClick={() =>
              setLive({
                ...live,
                hold: hold.pausedLeft !== undefined ? { ...hold, endAt: Date.now() + hold.pausedLeft * 1000, pausedLeft: undefined } : { ...hold, pausedLeft: Math.max(0, left) },
              })
            }
            aria-label={hold.pausedLeft !== undefined ? 'Weiter' : 'Pause'}
          >
            {hold.pausedLeft !== undefined ? '▶' : '❚❚'}
          </button>
          <button onClick={() => setLive({ ...live, hold: { ...hold, endAt: Date.now(), pausedLeft: undefined } })} aria-label="Weiter zur nächsten Phase">
            ⏭
          </button>
          <button onClick={() => setLive({ ...live, hold: undefined })} aria-label="Timer stoppen">
            ✕
          </button>
        </div>
      )}
      {picker && (
        <Picker
          onPick={(id) => {
            const d = exDef(id)
            setLive({ ...live, items: [...live.items, { ex: id, sets: Array.from({ length: d?.cat === 'stretch' ? 2 : 1 }, () => ({ sec: defSec(id), done: false })) }] })
            setPicker(false)
          }}
          onClose={() => setPicker(false)}
        />
      )}
    </div>
  )
}

function markDone(live: LiveMobility, i: number, k: number, done: boolean): LiveMobility {
  const items = live.items.map((x, j) => (j === i ? { ...x, sets: x.sets.map((s, m) => (m === k ? { ...s, done } : s)) } : x))
  const hold = live.hold && live.hold.i === i && live.hold.k === k ? undefined : live.hold
  return { ...live, items, hold }
}

let discardArmed = 0
function confirmDiscard() {
  if (Date.now() - discardArmed < 3000) return true
  discardArmed = Date.now()
  const el = document.createElement('div')
  el.className = 'toast'
  el.textContent = 'Nochmals tippen zum Verwerfen'
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 2500)
  return false
}

function SetRow({ n, s, running, onChange, onStart, onToggle }: { n: number; s: LiveSet; running: boolean; onChange: (s: LiveSet) => void; onStart: () => void; onToggle: () => void }) {
  return (
    <>
      <span className="str-n">{n}</span>
      <span className="mob-sec">
        <button onClick={() => onChange({ ...s, sec: Math.max(10, s.sec - 15) })} aria-label="15 s weniger">
          −
        </button>
        <input className="kg-in" type="number" inputMode="numeric" value={s.sec || ''} placeholder="s" onChange={(e) => onChange({ ...s, sec: Number(e.target.value) || 0 })} />
        <button onClick={() => onChange({ ...s, sec: s.sec + 15 })} aria-label="15 s mehr">
          +
        </button>
      </span>
      <button className={`str-check mob-play ${running ? 'on' : ''}`} onClick={onStart} disabled={s.done && !running} aria-label={running ? 'Timer stoppen' : 'Timer starten'}>
        {running ? '■' : '▶'}
      </button>
      <button className={`str-check ${s.done ? 'on' : ''}`} onClick={onToggle} aria-label={s.done ? 'Durchgang offen' : 'Durchgang erledigt'}>
        ✓
      </button>
    </>
  )
}

function Picker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const [cat, setCat] = useState<ExCat>('mobility')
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
          {CATS.map((c) => (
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

function Finish({ live, min, onBack, onSaved, save }: { live: LiveMobility; min: number; onBack: () => void; onSaved: () => void; save: (s: Session) => Promise<void> }) {
  const done = live.items
    .map((it) => ({ it, d: exDef(it.ex), sets: it.sets.filter((s) => s.done) }))
    .filter((x) => x.sets.length > 0)
  const nStretch = done.filter((x) => x.d?.cat === 'stretch').length
  const [type, setType] = useState<'mobility' | 'stretch'>(nStretch > done.length / 2 ? 'stretch' : 'mobility')
  const [share, setShare] = useState(false)
  const [rpe, setRpe] = useState<number>()
  const [notes, setNotes] = useState('')
  const [strava, setStrava] = useState<boolean | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const holdSec = done.reduce((a, x) => a + x.sets.reduce((b, s) => b + s.sec * (x.d?.perSide ? 2 : 1), 0), 0)

  const submit = async () => {
    setBusy(true)
    setErr('')
    const start = new Date(live.startedAt)
    const exercises: Exercise[] = done.map(({ it, d, sets }) => {
      const secs = [...new Set(sets.map((s) => s.sec))]
      const e: Exercise = {
        name: d?.name ?? it.ex,
        sets: sets.length * (d?.perSide ? 2 : 1),
        durationSec: secs.length === 1 ? secs[0] : Math.round(sets.reduce((a, s) => a + s.sec, 0) / sets.length),
        done: true,
      }
      if (d) Object.assign(e, { code: it.ex, stravaType: d.strava })
      if (secs.length > 1) e.notes = sets.map((s) => `${s.sec} s`).join(', ')
      return e
    })
    const mixed = nStretch > 0 && nStretch < done.length
    const s: Session = {
      id: newId(),
      date: today(),
      time: `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}`,
      section: 'health',
      type,
      status: 'done',
      title: mixed ? 'Mobilität & Dehnen' : EX_CAT_LABEL[type],
      durationMin: min,
      rpe,
      intensity: 'easy',
      source: 'app',
      exercises,
    }
    if (notes.trim()) s.comment = notes.trim()
    if (notes.trim() && share) s.stravaNote = true
    if (strava !== undefined) s.strava = strava
    try {
      await save(s)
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
          <b>{done.length}</b>
          <span>Übungen</span>
        </div>
        <div>
          <b>{done.reduce((a, x) => a + x.sets.length, 0)}</b>
          <span>Durchgänge</span>
        </div>
        <div>
          <b>{fmt(holdSec)}</b>
          <span>gehalten</span>
        </div>
      </div>
      {done.map(({ it, d, sets }) => (
        <div key={it.ex} className="muted">
          {d?.name ?? it.ex}: {sets.map((s) => `${s.sec} s`).join(', ')}
          {d?.perSide ? ' je Seite' : ''}
        </div>
      ))}
      <div className="trk-label">Eintragen als</div>
      <div className="seg">
        {(['mobility', 'stretch'] as const).map((k) => (
          <button key={k} className={type === k ? 'on' : ''} onClick={() => setType(k)}>
            {EX_CAT_LABEL[k]}
          </button>
        ))}
      </div>
      <RpeInput value={rpe} onChange={setRpe} from={1} />
      <NoteField value={notes} onChange={setNotes} share={share} onShare={setShare} />
      <StravaChoice s={{ id: '', date: '', section: 'health', type, status: 'done', title: '', strava }} onChange={setStrava} />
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
