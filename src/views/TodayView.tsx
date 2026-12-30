import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { HabitTicks } from '../components/Habits'
import { PainScale } from '../components/PainInput'
import { RehabToday } from '../components/RehabToday'
import { SessionCard } from '../components/SessionCard'
import { sessionColor, sessionIcon } from '../lib/categories'
import { addDays, clockOf, dayLabel, fmtDuration, shortDate, today } from '../lib/dates'
import { backupSnoozed, snoozeBackup } from '../lib/device'
import { backupDue } from '../lib/fullBackup'
import { sessionDetails } from '../lib/details'
import { isHabit } from '../lib/habits'
import { healthNotes, mergeHealth, sleepGrade, type HealthDay } from '../lib/health'
import { activeInjuries, KNEE_HINT, KNEE_HINT_DURING, loadsPart, painLabel, partLabel, PARTS, reactionOf, REACTION_LABEL, trackedParts, withReaction } from '../lib/injuries'
import { liveEntries, onLiveChange } from '../lib/live'
import { matchItems } from '../lib/plan'
import { advise, applyAdvice, nextFreeDay, type Advice, type DayCheck } from '../lib/readiness'
import { planWarnings } from '../lib/recovery'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import { useStarter } from '../components/Start'
import { SportLights, VerdictCard } from '../components/Verdict'
import { QuickPain } from '../components/QuickPain'
import { shortLine, shortOf } from '../lib/planText'
import { workoutKind } from '../lib/workout'
import { asksStart, metresText } from '../lib/descent'
import { StartOfPain } from '../components/StartOfPain'
import type { BodyPart, Pain, Reaction, Session } from '../lib/types'
import { FingerWhere, KneeWhere } from '../components/PainSpot'
import { WeekCard } from '../components/WeekCard'
import { fingerText, kneeText, lastingPain, lastSpot } from '../lib/pain'
import { ResumeCard } from './SessionTracker'

/** Startseite: kurzer Check, was heute ansteht (mit Vorschlag), was gemacht ist und was morgen kommt. */
export function TodayView() {
  const { sessions, ensureRange, config, checks, saveCheck, save, health } = useStore()
  const t = today()
  useEffect(() => {
    ensureRange(addDays(t, -60), addDays(t, 14)) // acht Wochen zurück für Urteil und Ampel
  }, [t, ensureRange])
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onLiveChange(refresh), [])

  const [stored, setCheck] = useDraftCheck(t, checks[t], saveCheck)
  // Werte der Uhr, von Hand Eingetragenes hat Vorrang
  const vitals = useMemo(() => mergeHealth(health, { ...checks, [t]: stored }), [health, checks, stored, t])
  const slept = vitals[t].sleepMin
  const check: DayCheck = stored.sleep === undefined && slept ? { ...stored, sleep: sleepGrade(slept) } : stored
  const { start, sheet } = useStarter([check, setCheck])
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
      <BackupReminder />
      <WeekCard />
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
        <section>
          <VerdictCard check={check} />
          <h3>Heute geplant</h3>
          {open.length ? (
            open.map((s, i) => (
              <PlannedCard
                key={s.id}
                s={s}
                first={i === 0}
                advice={check.keep?.includes(s.id) ? null : advise(s, check, sessions, config, checks)}
                warnings={warnings.get(s.id) ?? []}
                moveTo={nextFreeDay(s, sessions, config)}
                busy={busy}
                onStart={(short) => start(s, short)}
                onAccept={(a) => accept(s, a)}
                onPostpone={() => postpone(s)}
                onKeep={() => keep(s)}
              />
            ))
          ) : (
            <>
              <p className="muted">{done.length ? 'Alles erledigt.' : 'Nichts geplant.'}</p>
              {!done.length && <SportLights check={check} />}
            </>
          )}
          <button className="btn small" onClick={() => go(`neu?date=${t}`)}>
            + Einheit
          </button>
        </section>
        <CheckCard check={check} onChange={setCheck} vitals={vitals} day={t} fromWatch={stored.sleep === undefined && !!slept} yesterday={checks[addDays(t, -1)]} />
        <LastingPain check={check} />
        <FollowUps sessions={sessions} check={check} />
        <RehabToday check={check} onCheck={setCheck} />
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
      {sheet}
    </div>
  )
}

/** Schmerzt dieselbe Stelle länger als eine Woche: vorschlagen, sie als Verletzung zu verfolgen. */
function LastingPain({ check }: { check: DayCheck }) {
  const { checks, config } = useStore()
  const tracked = activeInjuries(config).map((i) => i.part)
  const list = lastingPain({ ...checks, [today()]: check }, today()).filter((x) => !tracked.includes(x.part))
  return (
    <>
      {list.map((x) => (
        <div key={x.part} className="card">
          <b>{x.name} schmerzt seit dem {shortDate(x.since)}</b>
          <span className="sub">Verfolge die Stelle als Verletzung: mit Übungen, eigenen Fragen und Verlauf. Zeig sie der Physio, wenn es nicht besser wird.</span>
          <button className="btn small" onClick={() => go(`reha/neu?part=${x.part}&name=${encodeURIComponent(x.name)}&seit=${x.since}`)}>
            Verletzung anlegen
          </button>
        </div>
      ))}
    </>
  )
}

/** Einmal im Monat an die Vollsicherung erinnern. */
function BackupReminder() {
  const { backend, config, loadedAt } = useStore()
  const [later, setLater] = useState(backupSnoozed)
  if (later || !loadedAt || backend.kind !== 'github' || !backupDue(config.backupAt, today())) return null
  return (
    <div className="card backup-due">
      <span>{config.backupAt ? `Letzte Sicherung am ${dayLabel(config.backupAt)}. Zeit für eine neue.` : 'Du hast noch keine Sicherung deiner Daten.'}</span>
      <div className="actions">
        <button className="btn small" onClick={() => go('einstellungen/sicherung')}>
          Jetzt sichern
        </button>
        <button className="btn small" onClick={() => (snoozeBackup(), setLater(true))}>
          In einer Woche
        </button>
      </div>
    </div>
  )
}

/** Check sofort anzeigen, aber gebündelt speichern: ein Eintrag statt einer pro Tipp. */
function useDraftCheck(day: string, stored: DayCheck | undefined, saveCheck: (d: string, c: DayCheck, base?: DayCheck) => Promise<void>): [DayCheck, (c: DayCheck) => void] {
  const [draft, setDraft] = useState<DayCheck | null>(null)
  const pending = useRef<DayCheck | null>(null)
  const timer = useRef(0)
  const base = useRef<DayCheck | undefined>(undefined) // Stand vor der ersten eigenen Änderung
  const write = useRef(saveCheck)
  useEffect(() => {
    write.current = saveCheck
  }, [saveCheck])
  useEffect(() => {
    const flush = () => {
      clearTimeout(timer.current)
      if (pending.current) void write.current(day, pending.current, base.current)
      pending.current = null
      setDraft(null)
    }
    document.addEventListener('visibilitychange', flush)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      flush()
    }
  }, [day])
  const set = (c: DayCheck) => {
    if (!pending.current) base.current = stored ?? {}
    setDraft(c)
    pending.current = c
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      pending.current = null
      void write.current(day, c, base.current)
      setDraft(null) // ab jetzt gilt wieder der gespeicherte Stand, auch mit Angaben vom anderen Gerät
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

/** Finger und Knie fragt der Check immer, andere Stellen bei Bedarf oder solange dort eine Verletzung aktiv ist. */
const EXTRA = PARTS.filter((p) => p.key !== 'finger' && p.key !== 'knee')

function CheckCard({ check, onChange, vitals, day, fromWatch, yesterday }: { yesterday?: DayCheck; check: DayCheck; onChange: (c: DayCheck) => void; vitals: Record<string, HealthDay>; day: string; fromWatch: boolean }) {
  const { config, checks } = useStore()
  const tracked = trackedParts(config)
  const watched = EXTRA.filter((x) => tracked.includes(x.key))
  const optional = EXTRA.filter((x) => !tracked.includes(x.key))
  const complete = watched.every((x) => check[x.key] !== undefined) && check.sleep !== undefined && check.tired !== undefined && check.finger !== undefined && check.knee !== undefined
  const [edit, setEdit] = useState(!complete)
  const extras = optional.filter((x) => check[x.key])
  const [more, setMore] = useState(false)
  const [sleepEdit, setSleepEdit] = useState(false)
  const [parts, setParts] = useState<string[]>(() => extras.map((x) => x.key))
  const set = (p: Partial<DayCheck>) => onChange({ ...check, ...p })
  const slept = vitals[day].sleepMin
  const notes = healthNotes(day, vitals) // nur zur Ansicht: Ein einzelner Tag sagt wenig, die Einordnung macht das Tagesurteil
  const body = notes.length > 0 && (
    <button className="link-more vitals" onClick={() => go('gesundheit/schlaf')}>
      {notes.map((n) => n.text).join(' · ')} ›
    </button>
  )
  if (complete && !edit)
    return (
      <button className="card check-sum" onClick={() => setEdit(true)}>
        <b>Check</b>
        <span>
          Schlaf {['', 'gut', 'mittel', 'schlecht'][check.sleep!]} · {['', 'frisch', 'etwas müde', 'sehr müde'][check.tired!]} · Finger {check.finger}
          {check.fingerSpot ? ` (${fingerText(check.fingerSpot)})` : ''}
          {check.sharp ? ' (stechend)' : ''} · Knie {check.knee}
          {check.kneeSpot ? ` (${kneeText(check.kneeSpot)})` : ''}
          {check.swollen ? ' (geschwollen)' : ''}
          {[...watched, ...extras].map((x) => ` · ${x.label} ${check[x.key]}`)}
          {notes.length > 0 && <small>{notes.map((n) => n.text).join(' · ')}</small>}
        </span>
        <span className="muted">ändern</span>
      </button>
    )
  return (
    <div className="card day-check">
      <b>Wie geht's dir heute?</b>
      {fromWatch && !sleepEdit ? (
        <button className="watch-sleep" onClick={() => setSleepEdit(true)}>
          Schlaf (Uhr): <b>{fmtDuration(slept!)}</b>, {['', 'gut', 'mittel', 'schlecht'][check.sleep!]} <span>ändern</span>
        </button>
      ) : (
        <Choice label={slept ? `Schlaf (${fmtDuration(slept)})` : 'Schlaf'} value={check.sleep} options={[[1, 'gut'], [2, 'mittel'], [3, 'schlecht']]} onChange={(sleep) => set({ sleep })} />
      )}
      {body}
      <Choice label="Müdigkeit" value={check.tired} options={[[1, 'frisch'], [2, 'etwas müde'], [3, 'sehr müde']]} onChange={(tired) => set({ tired, tiredAt: day === today() ? clockOf(Date.now()) : undefined })} />
      <QuickPain label="Finger" yesterday={yesterday?.finger} value={check.finger} onChange={(finger) => set({ finger, ...(finger ? {} : { sharp: undefined, fingerSpot: undefined }) })} />
      {!!check.finger && <FingerWhere value={check.fingerSpot} suggested={lastSpot(checks, day, 'fingerSpot')} onChange={(fingerSpot) => set({ fingerSpot })} />}
      {!!check.finger && (
        <label className="check">
          <input type="checkbox" checked={!!check.sharp} onChange={(e) => set({ sharp: e.target.checked || undefined })} /> stechender Schmerz
        </label>
      )}
      <QuickPain part="knee" label={painLabel('knee')} hint={KNEE_HINT} yesterday={yesterday?.knee} value={check.knee} onChange={(knee) => set({ knee, ...(knee ? {} : { swollen: undefined, kneeSpot: undefined }) })} />
      {!!check.knee && <KneeWhere value={check.kneeSpot} suggested={lastSpot(checks, day, 'kneeSpot')} onChange={(kneeSpot) => set({ kneeSpot })} />}
      {!!check.knee && (
        <label className="check">
          <input type="checkbox" checked={!!check.swollen} onChange={(e) => set({ swollen: e.target.checked || undefined })} /> geschwollen
        </label>
      )}
      {watched.map((x) => (
        <QuickPain key={x.key} part={x.key} label={x.label} yesterday={yesterday?.[x.key]} value={check[x.key]} onChange={(v) => set({ [x.key]: v })} />
      ))}
      <button className="goal-toggle" aria-expanded={more || extras.length > 0} onClick={() => setMore(!more)}>
        {more || extras.length ? '▾' : '▸'} Sonst etwas?
      </button>
      {(more || extras.length > 0) && (
        <>
          <div className="trk-chips wrap" role="group" aria-label="Schmerz an anderer Stelle">
            {optional.map((x) => {
              const on = parts.includes(x.key)
              return (
                <button key={x.key} className={on ? 'on' : ''} aria-pressed={on} onClick={() => (setParts(on ? parts.filter((k) => k !== x.key) : [...parts, x.key]), on && set({ [x.key]: undefined }))}>
                  {x.label}
                </button>
              )
            })}
          </div>
          {optional.filter((x) => parts.includes(x.key)).map((x) => (
            <PainScale key={x.key} part={x.key} label={x.label} value={check[x.key]} onChange={(v) => set({ [x.key]: v })} />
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
  first,
  advice,
  warnings,
  moveTo,
  busy,
  onStart,
  onAccept,
  onPostpone,
  onKeep,
}: {
  s: Session
  first: boolean // Orange gehört nur dem nächsten Schritt: erst der Vorschlag, dann «Starten» der ersten Einheit
  advice: Advice | null
  warnings: string[]
  moveTo?: string
  busy: boolean
  onStart: (short?: boolean) => void
  onAccept: (a: Advice) => void
  onPostpone: () => void
  onKeep: () => void
}) {
  const { config } = useStore()
  const kind = workoutKind(s, config)
  const short = kind === 'routine' || kind === 'sets' ? shortOf(s) : undefined
  const inWords = !short && shortLine(s)
  const details = sessionDetails(s, config, { noMeta: true })
  return (
    <div className="card today-card" style={{ borderLeftColor: sessionColor(s, 'all') }}>
      <button className="today-open" onClick={() => go(`s/${encodeURIComponent(s.id)}`)}>
        <b>
          {sessionIcon(s)} {s.title}
        </b>
        <span className="sub clamp3">{[s.time, fmtDuration(s.durationMin), details[0]].filter(Boolean).join(' · ')}</span>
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
              <button className={`btn small ${first ? 'primary' : ''}`} disabled={busy} onClick={() => onAccept(advice)}>
                {advice.action !== 'postpone' ? 'Übernehmen' : moveTo ? `Auf ${shortDate(moveTo)} verschieben` : 'Heute auslassen'}
              </button>
              {advice.action !== 'postpone' && moveTo && (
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
        <button className={`btn today-start ${first && !advice?.action ? 'primary' : ''}`} onClick={() => onStart()}>
          Starten
        </button>
      )}
      {short && (
        <button className="btn today-short" onClick={() => onStart(true)}>
          Wenig Zeit? Kurzfassung, ca. {short.durationMin} min
        </button>
      )}
      {inWords && <p className="sub">Wenig Zeit: {inWords}</p>}
    </div>
  )
}

/** Nachfragen nach Einheiten, die eine verfolgte Stelle belasten: während, eine Stunde danach und am nächsten Morgen. */
function FollowUps({ sessions, check }: { sessions: Session[]; check: DayCheck }) {
  const { save, config } = useStore()
  const t = today()
  const [starts, setStarts] = useState<Record<string, Pain['start']>>({})
  const [drafts, setDrafts] = useState<Record<string, Reaction>>({})
  const now = Date.now()
  const recent = sessions.filter((s) => s.status === 'done' && s.section !== 'health' && (s.date === t || s.date === addDays(t, -1)))
  const groups = trackedParts(config)
    .map((part) => ({
      part,
      list: recent
        .filter((s) => loadsPart(part, s))
        .map((s) => {
          const end = s.time ? new Date(`${s.date}T${s.time}`).getTime() + (s.durationMin ?? 0) * 60_000 : 0
          const r = reactionOf(s.pain, part)
          const ask: (keyof Reaction)[] = []
          if (r.during === undefined) ask.push('during')
          if (r.h1 === undefined && now - end > 3_600_000) ask.push('h1')
          if (r.next === undefined && s.date < t) ask.push('next')
          return { s, ask }
        })
        .filter((x) => x.ask.length),
    }))
    .filter((g) => g.list.length)
  if (!groups.length) return null
  const card = (part: BodyPart, s: Session, ask: (keyof Reaction)[]) => {
    const key = `${part}:${s.id}`
    // Der Wert aus dem heutigen Check ist zugleich der Wert am Morgen danach
    const d: Reaction = { ...(ask.includes('next') && check[part] !== undefined ? { next: check[part] } : {}), ...drafts[key] }
    return (
      <div key={key} className="card">
        <b>
          {sessionIcon(s)} {s.title}
        </b>
        <span className="sub">{[dayLabel(s.date), fmtDuration(s.durationMin), metresText(s)].filter(Boolean).join(' · ')}</span>
        {ask.map((k, i) => (
          <PainScale key={k} part={part} label={`${painLabel(part)}, ${REACTION_LABEL[k]}`} hint={part === 'knee' && i === 0 ? (k === 'during' ? KNEE_HINT_DURING : KNEE_HINT) : undefined} value={d[k]} onChange={(v) => setDrafts({ ...drafts, [key]: { ...d, [k]: v } })} />
        ))}
        {asksStart(s, part, d) && <StartOfPain type={s.type} value={starts[key] ?? s.pain?.start} onChange={(v) => setStarts({ ...starts, [key]: v })} />}
        <button className="btn small" disabled={!ask.some((k) => d[k] !== undefined)} onClick={() => save({ ...s, pain: { ...withReaction(s.pain, part, d), ...(starts[key] ? { start: starts[key] } : {}) } }, s)}>
          Speichern
        </button>
      </div>
    )
  }
  return (
    <>
      {groups.map(({ part, list }) => (
        <section key={part}>
          <h3>Reaktion nach der Einheit: {partLabel(part)}</h3>
          {list.map(({ s, ask }) => card(part, s, ask))}
        </section>
      ))}
    </>
  )
}
