import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { HabitTicks } from '../components/Habits'
import { PAIN_LABEL, PainScale } from '../components/PainInput'
import { SessionCard } from '../components/SessionCard'
import { sessionColor, typeInfo } from '../lib/categories'
import { addDays, dayLabel, fmtDuration, shortDate, today } from '../lib/dates'
import { sessionDetails } from '../lib/details'
import { isHabit } from '../lib/habits'
import { cleanHealth, healthNotes, sleepGrade, type HealthDay } from '../lib/health'
import { loadsKnee } from '../lib/knee'
import { liveEntries, onLiveChange } from '../lib/live'
import { matchItems } from '../lib/plan'
import { advise, applyAdvice, nextFreeDay, type Advice, type DayCheck } from '../lib/readiness'
import { planWarnings } from '../lib/recovery'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import { startWorkout, workoutKind } from '../lib/workout'
import type { Pain, Session } from '../lib/types'
import { ResumeCard } from './SessionTracker'

/** Startseite: kurzer Check, was heute ansteht (mit Vorschlag), was gemacht ist und was morgen kommt. */
export function TodayView() {
  const { sessions, ensureRange, config, checks, saveCheck, save, health } = useStore()
  const t = today()
  useEffect(() => {
    ensureRange(addDays(t, -7), addDays(t, 14))
  }, [t, ensureRange])
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onLiveChange(refresh), [])

  const [stored, setCheck] = useDraftCheck(t, checks[t], saveCheck)
  // Werte der Uhr, von Hand Eingetragenes hat Vorrang
  const vitals = useMemo(() => {
    const days = new Set([...Object.keys(health), ...Object.keys(checks), t])
    return Object.fromEntries([...days].map((d) => [d, { ...cleanHealth(health[d]), ...cleanHealth(d === t ? stored : checks[d]) }]))
  }, [health, checks, stored, t])
  const slept = vitals[t].sleepMin
  const check: DayCheck = stored.sleep === undefined && slept ? { ...stored, sleep: sleepGrade(slept) } : stored
  const [undo, setUndo] = useState<{ before: Session; after: Session } | null>(null)
  const [busy, setBusy] = useState(false)

  const items = matchItems(sessions.filter((s) => s.date === t && !isHabit(s)))
  const open = items.filter((i) => i.state === 'planned').map((i) => i.s)
  const done = items.filter((i) => i.done).map((i) => i.done!)
  const skipped = items.filter((i) => i.s.status === 'skipped').map((i) => i.s)
  const tomorrow = sessions.filter((s) => s.date === addDays(t, 1) && s.status === 'planned' && !isHabit(s))
  const warnings = useMemo(() => planWarnings(sessions.filter((s) => s.date >= addDays(t, -3) && s.date <= addDays(t, 2)), config), [sessions, config, t])

  const accept = async (s: Session, a: Advice) => {
    setBusy(true)
    const next = applyAdvice(s, a, sessions, config)
    await save(next, s)
    // Heute nicht noch einmal vorschlagen (verschobene Einheiten prüft ihr neuer Tag selbst)
    if (a.action !== 'postpone') keep(s)
    setUndo({ before: s, after: next })
    setBusy(false)
  }
  const postpone = (s: Session) => accept(s, { action: 'postpone', text: 'Verschoben', why: 'von dir gewählt' })
  const keep = (s: Session) => setCheck({ ...check, keep: [...(check.keep ?? []), s.id] })

  return (
    <div className="page heute">
      <h2>{dayLabel(t)}</h2>
      {liveEntries().map((e) => (
        <ResumeCard key={e.key} title={`${e.icon} ${e.title}`} sub={e.sub} onResume={() => go(e.route)} onDiscard={() => (e.discard(), refresh())} />
      ))}
      {undo && (
        <div className="card undo">
          <span>
            {undo.after.date !== undo.before.date ? `${undo.before.title}: verschoben auf ${dayLabel(undo.after.date)}` : undo.after.status === 'skipped' ? `${undo.before.title}: heute ausgelassen` : `${undo.after.title}: angepasst`}
          </span>
          <button
            className="btn small"
            disabled={busy}
            onClick={async () => {
              await save(undo.before, undo.after)
              setCheck({ ...check, keep: check.keep?.filter((id) => id !== undo.before.id) })
              setUndo(null)
            }}
          >
            Rückgängig
          </button>
        </div>
      )}
      <div className="cols">
        <CheckCard check={check} onChange={setCheck} vitals={vitals} day={t} fromWatch={stored.sleep === undefined && !!slept} />
        <FollowUps sessions={sessions} kneeToday={check.knee} />
        <section>
          <h3>Heute geplant</h3>
          {open.length ? (
            open.map((s) => (
              <PlannedCard
                key={s.id}
                s={s}
                advice={check.keep?.includes(s.id) ? null : advise(s, check, sessions, config, checks)}
                warnings={warnings.get(s.id) ?? []}
                moveTo={nextFreeDay(s, sessions, config)}
                busy={busy}
                onAccept={(a) => accept(s, a)}
                onPostpone={() => postpone(s)}
                onKeep={() => keep(s)}
              />
            ))
          ) : (
            <p className="muted">{done.length ? 'Alles erledigt.' : 'Nichts geplant.'}</p>
          )}
          <button className="btn small" onClick={() => go(`neu?date=${t}`)}>
            + Einheit
          </button>
        </section>
        <HabitTicks sessions={sessions} />
        {done.length > 0 && (
          <section>
            <h3>Erledigt</h3>
            {done.map((s) => (
              <SessionCard key={s.id} s={s} mode="all" />
            ))}
          </section>
        )}
        {skipped.length > 0 && (
          <section>
            <h3>Ausgelassen</h3>
            {skipped.map((s) => (
              <SessionCard key={s.id} s={s} mode="all" details={s.adjusted ? [s.adjusted] : undefined} />
            ))}
          </section>
        )}
        <section>
          <h3>Morgen</h3>
          {tomorrow.length ? tomorrow.map((s) => <SessionCard key={s.id} s={s} mode="all" details={warnings.get(s.id)} />) : <p className="muted">Nichts geplant.</p>}
        </section>
      </div>
    </div>
  )
}

/** Check sofort anzeigen, aber gebündelt speichern: ein Eintrag statt einer pro Tipp. */
function useDraftCheck(day: string, stored: DayCheck | undefined, saveCheck: (d: string, c: DayCheck) => Promise<void>): [DayCheck, (c: DayCheck) => void] {
  const [draft, setDraft] = useState<DayCheck | null>(null)
  const pending = useRef<DayCheck | null>(null)
  const timer = useRef(0)
  const write = useRef(saveCheck)
  useEffect(() => {
    write.current = saveCheck
  }, [saveCheck])
  useEffect(() => {
    const flush = () => {
      clearTimeout(timer.current)
      if (pending.current) void write.current(day, pending.current)
      pending.current = null
    }
    document.addEventListener('visibilitychange', flush)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      flush()
    }
  }, [day])
  const set = (c: DayCheck) => {
    setDraft(c)
    pending.current = c
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      pending.current = null
      void write.current(day, c)
    }, 1500)
  }
  return [draft ?? stored ?? {}, set]
}

function Choice<T extends number>({ label, value, options, onChange }: { label: string; value?: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="choice">
      <div className="trk-label">{label}</div>
      <div className="seg">
        {options.map(([v, l]) => (
          <button key={v} className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}

const EXTRA = [
  { key: 'elbow', label: 'Ellbogen' },
  { key: 'shoulder', label: 'Schulter' },
  { key: 'back', label: 'Rücken' },
] as const

function CheckCard({ check, onChange, vitals, day, fromWatch }: { check: DayCheck; onChange: (c: DayCheck) => void; vitals: Record<string, HealthDay>; day: string; fromWatch: boolean }) {
  const complete = check.sleep !== undefined && check.tired !== undefined && check.finger !== undefined && check.knee !== undefined
  const [edit, setEdit] = useState(!complete)
  const extras = EXTRA.filter((x) => check[x.key])
  const [more, setMore] = useState(false)
  const [parts, setParts] = useState<string[]>(() => extras.map((x) => x.key))
  const set = (p: Partial<DayCheck>) => onChange({ ...check, ...p })
  const slept = vitals[day].sleepMin
  const notes = healthNotes(day, vitals)
  const body = notes.length > 0 && (
    <span className={`sub ${notes.some((n) => n.warn) ? 'warn' : ''}`}>
      {notes.map((n) => n.text).join(' · ')}
      {notes.some((n) => n.warn) && '. Das weicht deutlich ab: Fühlst du dich auch müde, mach heute weniger.'}
    </span>
  )
  if (complete && !edit)
    return (
      <button className="card check-sum" onClick={() => setEdit(true)}>
        <b>Check</b>
        <span>
          Schlaf {['', 'gut', 'mittel', 'schlecht'][check.sleep!]} · {['', 'frisch', 'etwas müde', 'sehr müde'][check.tired!]} · Finger {check.finger}
          {check.sharp ? ' (stechend)' : ''} · Knie {check.knee}
          {check.swollen ? ' (geschwollen)' : ''}
          {extras.map((x) => ` · ${x.label} ${check[x.key]}`)}
          {body}
        </span>
        <span className="muted">ändern</span>
      </button>
    )
  return (
    <div className="card day-check">
      <b>Wie geht's dir heute?</b>
      <Choice label={slept ? `Schlaf (${fromWatch ? 'Uhr: ' : ''}${fmtDuration(slept)})` : 'Schlaf'} value={check.sleep} options={[[1, 'gut'], [2, 'mittel'], [3, 'schlecht']]} onChange={(sleep) => set({ sleep })} />
      {body}
      <Choice label="Müdigkeit" value={check.tired} options={[[1, 'frisch'], [2, 'etwas müde'], [3, 'sehr müde']]} onChange={(tired) => set({ tired })} />
      <PainScale label="Finger" value={check.finger} onChange={(finger) => set({ finger, ...(finger ? {} : { sharp: undefined }) })} />
      {!!check.finger && (
        <label className="check">
          <input type="checkbox" checked={!!check.sharp} onChange={(e) => set({ sharp: e.target.checked || undefined })} /> stechender Schmerz
        </label>
      )}
      <PainScale label="Knie" value={check.knee} onChange={(knee) => set({ knee, ...(knee ? {} : { swollen: undefined }) })} />
      {!!check.knee && (
        <label className="check">
          <input type="checkbox" checked={!!check.swollen} onChange={(e) => set({ swollen: e.target.checked || undefined })} /> geschwollen
        </label>
      )}
      <button className="goal-toggle" aria-expanded={more || extras.length > 0} onClick={() => setMore(!more)}>
        {more || extras.length ? '▾' : '▸'} Sonst etwas?
      </button>
      {(more || extras.length > 0) && (
        <>
          <div className="trk-chips wrap" role="group" aria-label="Schmerz an anderer Stelle">
            {EXTRA.map((x) => {
              const on = parts.includes(x.key)
              return (
                <button key={x.key} className={on ? 'on' : ''} aria-pressed={on} onClick={() => (setParts(on ? parts.filter((k) => k !== x.key) : [...parts, x.key]), on && set({ [x.key]: undefined }))}>
                  {x.label}
                </button>
              )
            })}
          </div>
          {EXTRA.filter((x) => parts.includes(x.key)).map((x) => (
            <PainScale key={x.key} label={x.label} value={check[x.key]} onChange={(v) => set({ [x.key]: v })} />
          ))}
          <div className="grid3">
            <label>
              Schlaf (h)
              <input type="number" inputMode="decimal" step="0.25" min={0} max={16} defaultValue={check.sleepMin ? check.sleepMin / 60 : ''} onBlur={(e) => set({ sleepMin: e.target.value ? Math.round(Number(e.target.value) * 60) : undefined })} />
            </label>
            <label>
              Ruhepuls
              <input type="number" inputMode="numeric" defaultValue={check.restHr ?? ''} onBlur={(e) => set({ restHr: Number(e.target.value) || undefined })} />
            </label>
            <label>
              HRV (ms)
              <input type="number" inputMode="numeric" defaultValue={check.hrv ?? ''} onBlur={(e) => set({ hrv: Number(e.target.value) || undefined })} />
            </label>
          </div>
        </>
      )}
      {complete && (
        <button className="btn small" onClick={() => setEdit(false)}>
          Fertig
        </button>
      )}
    </div>
  )
}

function PlannedCard({
  s,
  advice,
  warnings,
  moveTo,
  busy,
  onAccept,
  onPostpone,
  onKeep,
}: {
  s: Session
  advice: Advice | null
  warnings: string[]
  moveTo: string
  busy: boolean
  onAccept: (a: Advice) => void
  onPostpone: () => void
  onKeep: () => void
}) {
  const { config } = useStore()
  const kind = workoutKind(s, config)
  const details = sessionDetails(s, { noMeta: true })
  return (
    <div className="card today-card" style={{ borderLeftColor: sessionColor(s, 'all') }}>
      <button className="today-open" onClick={() => go(`s/${encodeURIComponent(s.id)}`)}>
        <b>
          {typeInfo(s.type).icon} {s.title}
        </b>
        <span className="sub">{[s.time, fmtDuration(s.durationMin), details[0]].filter(Boolean).join(' · ')}</span>
      </button>
      {s.adjusted && <p className="today-adj">Angepasst: {s.adjusted}</p>}
      {warnings.map((w) => (
        <p key={w} className="today-warn">
          ⚠ {w}
        </p>
      ))}
      {advice && (
        <div className={`advice ${advice.action === 'skip' ? 'stop' : ''}`}>
          <b>{advice.text}</b>
          <span>{advice.why}</span>
          {advice.action && (
            <div className="actions">
              <button className="btn small primary" disabled={busy} onClick={() => onAccept(advice)}>
                {advice.action === 'postpone' ? `Auf ${shortDate(moveTo)} verschieben` : 'Übernehmen'}
              </button>
              {advice.action !== 'postpone' && (
                <button className="btn small" disabled={busy} onClick={onPostpone}>
                  Auf {shortDate(moveTo)}
                </button>
              )}
              <button className="btn small" disabled={busy} onClick={onKeep}>
                Wie geplant
              </button>
            </div>
          )}
        </div>
      )}
      {kind && (
        <button className="btn primary today-start" onClick={() => startWorkout(s, config)}>
          ▶ Starten
        </button>
      )}
    </div>
  )
}

/** Nachfragen zum Knie nach Ausdauer: während, eine Stunde danach und am nächsten Morgen. Knie-Kraft fragt nur beim Abschluss. */
function FollowUps({ sessions, kneeToday }: { sessions: Session[]; kneeToday?: number }) {
  const { save } = useStore()
  const t = today()
  const [drafts, setDrafts] = useState<Record<string, Pain>>({})
  const now = Date.now()
  const list = sessions
    .filter((s) => s.status === 'done' && (s.date === t || s.date === addDays(t, -1)) && s.section === 'endurance' && loadsKnee(s))
    .map((s) => {
      const end = s.time ? new Date(`${s.date}T${s.time}`).getTime() + (s.durationMin ?? 0) * 60_000 : 0
      const ask: (keyof Pain)[] = []
      if (s.pain?.knee === undefined) ask.push('knee')
      if (s.pain?.knee1h === undefined && now - end > 3_600_000) ask.push('knee1h')
      if (s.pain?.kneeNext === undefined && s.date < t) ask.push('kneeNext')
      return { s, ask }
    })
    .filter((x) => x.ask.length)
  if (!list.length) return null
  return (
    <section>
      <h3>Wie hat das Knie reagiert?</h3>
      {list.map(({ s, ask }) => {
        // Der Knie-Wert aus dem heutigen Check ist zugleich der Wert am Morgen danach
        const d: Pain = { ...(ask.includes('kneeNext') && kneeToday !== undefined ? { kneeNext: kneeToday } : {}), ...drafts[s.id] }
        return (
          <div key={s.id} className="card">
            <b>
              {typeInfo(s.type).icon} {s.title}
            </b>
            <span className="sub">{dayLabel(s.date)}</span>
            {ask.map((k) => (
              <PainScale key={k} label={PAIN_LABEL[k]} value={d[k]} onChange={(v) => setDrafts({ ...drafts, [s.id]: { ...d, [k]: v } })} />
            ))}
            <button className="btn small primary" disabled={!ask.some((k) => d[k] !== undefined)} onClick={() => save({ ...s, pain: { ...s.pain, ...d } }, s)}>
              Speichern
            </button>
          </div>
        )
      })}
    </section>
  )
}
