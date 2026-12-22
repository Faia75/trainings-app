import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { PAIN_LABEL, PainScale, loadsKnee } from '../components/PainInput'
import { SessionCard } from '../components/SessionCard'
import { sessionColor, typeInfo } from '../lib/categories'
import { addDays, dayLabel, fmtDuration, shortDate, today } from '../lib/dates'
import { sessionDetails } from '../lib/details'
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
  const { sessions, ensureRange, config, checks, saveCheck, save } = useStore()
  const t = today()
  useEffect(() => {
    ensureRange(addDays(t, -7), addDays(t, 14))
  }, [t, ensureRange])
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onLiveChange(refresh), [])

  const [check, setCheck] = useDraftCheck(t, checks[t], saveCheck)
  const [undo, setUndo] = useState<{ before: Session; after: Session } | null>(null)
  const [busy, setBusy] = useState(false)

  const items = matchItems(sessions.filter((s) => s.date === t))
  const open = items.filter((i) => i.state === 'planned').map((i) => i.s)
  const done = items.filter((i) => i.done).map((i) => i.done!)
  const skipped = items.filter((i) => i.s.status === 'skipped').map((i) => i.s)
  const tomorrow = sessions.filter((s) => s.date === addDays(t, 1) && s.status === 'planned')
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
        <CheckCard check={check} onChange={setCheck} />
        <FollowUps sessions={sessions} kneeToday={check.knee} />
        <section>
          <h3>Heute geplant</h3>
          {open.length ? (
            open.map((s) => (
              <PlannedCard
                key={s.id}
                s={s}
                advice={check.keep?.includes(s.id) ? null : advise(s, check, sessions, config)}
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

function CheckCard({ check, onChange }: { check: DayCheck; onChange: (c: DayCheck) => void }) {
  const complete = check.sleep !== undefined && check.tired !== undefined && check.finger !== undefined && check.knee !== undefined
  const [edit, setEdit] = useState(!complete)
  const set = (p: Partial<DayCheck>) => onChange({ ...check, ...p })
  if (complete && !edit)
    return (
      <button className="card check-sum" onClick={() => setEdit(true)}>
        <b>Check</b>
        <span>
          Schlaf {['', 'gut', 'mittel', 'schlecht'][check.sleep!]} · {['', 'frisch', 'etwas müde', 'sehr müde'][check.tired!]} · Finger {check.finger}
          {check.sharp ? ' (stechend)' : ''} · Knie {check.knee}
          {check.swollen ? ' (geschwollen)' : ''}
        </span>
        <span className="muted">ändern</span>
      </button>
    )
  return (
    <div className="card day-check">
      <b>Wie geht's dir heute?</b>
      <Choice label="Schlaf" value={check.sleep} options={[[1, 'gut'], [2, 'mittel'], [3, 'schlecht']]} onChange={(sleep) => set({ sleep })} />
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

/** Nachfragen zum Knie: während, eine Stunde danach und am nächsten Morgen. */
function FollowUps({ sessions, kneeToday }: { sessions: Session[]; kneeToday?: number }) {
  const { save } = useStore()
  const t = today()
  const [drafts, setDrafts] = useState<Record<string, Pain>>({})
  const now = Date.now()
  const list = sessions
    .filter((s) => s.status === 'done' && (s.date === t || s.date === addDays(t, -1)) && loadsKnee(s))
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
