import { downOf, downWord, metres } from '../lib/descent'
import { normHold, setText } from '../lib/exerciseLog'
import { Sketch } from '../components/Sketch'
import { StravaChoice } from '../components/StravaChoice'
import { uploadsToStrava } from '../lib/strava'
import { exDef, matchExercise, sketchOf } from '../lib/exercises'
import { sideOf } from '../lib/routine'
import { useStarter } from '../components/Start'
import { LastComment } from '../components/LastComment'
import { shortOf } from '../lib/planText'
import { lastComment } from '../lib/sets'
import { workoutKind, type WorkoutKind } from '../lib/workout'

const WORKOUT_HINT: Record<WorkoutKind, string> = {
  campus: 'Sprossen-Ansicht mit Pausen-Timer',
  finger: 'Hangboard-Timer',
  routine: 'Intervall-Timer mit Skizzen',
  sets: 'Satz für Satz mit Pausen-Timer',
  climb: 'Boulder und Routen erfassen',
}
import { useEffect, useState } from 'react'
import { PAIN_LABEL, PainInput, loadsKnee, painAreas, type PainKey } from '../components/PainInput'
import { curveKey } from '../lib/outbox'
import { CfChart, ForceCurve } from '../components/Charts'
import { INTENSITY_LABEL, STATUS_LABEL, isInterval, sessionIcon, typeInfo } from '../lib/categories'
import { dayLabel, fmtDuration, fmtSec } from '../lib/dates'
import { back, go } from '../lib/router'
import { enduranceIntensity } from '../lib/stats'
import { ink } from '../lib/theme'
import { withBlocks } from '../lib/climbing'
import { ProblemRow, SessionSummary } from './SessionTracker'
import { useStore } from '../lib/store'
import { applyTests, evaluateTests, refKey, refLabel, refName, resolveBlocks } from '../lib/fingerProfile'
import { isWarmup } from '../lib/fingerSteps'
import { rideOf, stepsMin, stepText } from '../lib/steps'
import { GripSketch } from '../components/GripSketch'
import { holdOf } from '../lib/devices'
import type { Exercise, FingerBlock, FingerResult, Pain, Session } from '../lib/types'
import { LapsDetail } from '../components/Laps'
import { SessionMuscles } from '../components/SessionMuscles'
import { SessionZones } from '../components/Zones'
import { ZONES, zoneTimes } from '../lib/zones'
import { CampusRow } from './CampusView'
import { Bolt } from '../components/Bolt'

export function SessionDetail({ id }: { id: string }) {
  const { get, save, remove, config, sessions } = useStore()
  const { start, sheet } = useStarter()
  const s = get(id)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  if (!s) return <div className="page"><p className="muted">Einheit nicht gefunden (evtl. noch am Laden).</p></div>

  const t = typeInfo(s.type)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setErr(null)
    try {
      await fn()
    } catch (e) {
      setErr(String((e as Error).message ?? e))
    } finally {
      setBusy(false)
    }
  }
  const update = (patch: Partial<Session>) => run(() => save({ ...s, ...patch }, s))
  // Mit Puls zeigt die Einheit ihre Zonen, die grobe Intensität braucht es dann nicht
  const kind = workoutKind(s, config)
  const short = kind === 'routine' || kind === 'sets' ? shortOf(s) : undefined
  const zones = s.section === 'endurance' && zoneTimes(s, config).total > 0
  const intensity = zones ? undefined : s.section === 'endurance' ? enduranceIntensity(s, config) : s.intensity

  return (
    <div className="page detail">
      <div className="detail-head" style={{ borderColor: t.color }}>
        <span className="type" style={{ color: ink(t.color) }}>
          {sessionIcon(s)} {t.label}
          {isInterval(s) && (
            <span className="power">
              <Bolt /> Intervall
            </span>
          )}
        </span>
        <h2>{s.title}</h2>
        <p className="muted">
          {dayLabel(s.date)}
          {s.time ? `, ${s.time}` : ''} · {STATUS_LABEL[s.status]}
          {s.planName ? ` · Plan: ${s.planName}` : ''}
          {s.shortened ? ' · Kurzfassung' : ''}
          {s.source === 'strava' ? ' · via Strava' : ''}
        </p>
      </div>

      <div className="stats">
        {s.durationMin ? <Stat label="Dauer" value={fmtDuration(s.durationMin)} /> : null}
        {s.rpe ? <Stat label="RPE" value={`${s.rpe}/10`} /> : null}
        {s.quality ? <Stat label="Ausführung" value={`${'★'.repeat(s.quality)}${'☆'.repeat(5 - s.quality)}`} /> : null}
        {s.finger?.progress ? <Stat label="Hangs" value={`${s.finger.progress.done}/${s.finger.progress.total}`} /> : null}
        {intensity ? <Stat label="Intensität" value={INTENSITY_LABEL[intensity]} /> : null}
        {s.location ? <Stat label="Ort" value={s.location} /> : null}
        {s.board ? <Stat label="Board" value={`${s.board.name}${s.board.angle ? ` ${s.board.angle}°` : ''}`} /> : null}
        {s.endurance?.distanceKm ? <Stat label="Distanz" value={`${s.endurance.distanceKm.toFixed(1)} km`} /> : null}
        {downOf(s) ? <Stat label={downWord(s.type)} value={metres(downOf(s)!)} /> : null}
        {s.endurance?.elevationM ? <Stat label="Höhenmeter" value={`${Math.round(s.endurance.elevationM)} hm`} /> : null}
        {s.endurance?.movingTimeMin ? <Stat label="Bewegungszeit" value={fmtDuration(s.endurance.movingTimeMin)} /> : null}
        {s.endurance?.avgHr ? <Stat label="Ø Puls" value={`${Math.round(s.endurance.avgHr)}`} /> : null}
        {s.endurance?.maxHr ? <Stat label="Max Puls" value={`${Math.round(s.endurance.maxHr)}`} /> : null}
        {s.endurance?.relativeEffort ? <Stat label="Relative Effort" value={`${s.endurance.relativeEffort}`} /> : null}
        {s.endurance?.calories ? <Stat label="Kalorien" value={`${s.endurance.calories} kcal`} /> : null}
        {s.endurance?.avgWatts ? <Stat label="Ø Watt" value={`${Math.round(s.endurance.avgWatts)}`} /> : null}
      </div>

      {s.adjusted && <p className="today-adj">Angepasst: {s.adjusted}</p>}
      {s.status === 'planned' && <LastComment c={lastComment(sessions, s)} />}
      {s.comment && (
        <p className="notes own">
          <b>Deine Notiz</b>
          {'\n'}
          {s.comment}
        </p>
      )}
      {s.notes && <p className="notes">{s.notes}</p>}

      {s.steps && s.steps.length > 0 && (
        <section>
          <h3>Ablauf{stepsMin(s.steps) ? ` (${fmtDuration(stepsMin(s.steps)!)})` : ''}</h3>
          <ol className="wsteps">
            {s.steps.map((x, i) => (
              <li key={i}>
                <i style={{ background: ZONES[x.zone - 1]?.color }} />
                {stepText(x, rideOf(s, config))}
              </li>
            ))}
          </ol>
        </section>
      )}
      {s.finger && <FingerDetail s={s} />}
      {s.problems && s.problems.length > 0 && <ProblemsDetail s={s} />}
      {s.campus && s.campus.entries.length > 0 && (
        <section>
          <h3>Campus{s.campus.routine ? ` · ${s.campus.routine}` : ''}</h3>
          <p className="muted">
            {s.campus.entries.length} Sätze, {s.campus.entries.filter((e) => e.ok).length} sauber
          </p>
          {s.campus.entries.map((e, i) => (
            <CampusRow key={i} e={e} />
          ))}
        </section>
      )}
      {s.exercises && s.exercises.length > 0 && (
        <section>
          <h3>Übungen</h3>
          {s.exercises.some((e) => libraryOf(e)) && <p className="hint">Übung antippen für Video, Erklärung und Muskelbild.</p>}
          {s.exercises.map((e, i) => (
            <ExerciseRow
              key={i}
              e={e}
              planned={s.status !== 'done'}
              disabled={busy}
              onToggle={() => update({ exercises: s.exercises!.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })}
            />
          ))}
        </section>
      )}

      {zones && <SessionZones s={s} config={config} />}
      {s.endurance?.laps && s.endurance.laps.length > 1 && <LapsDetail s={s} config={config} />}

      {s.status === 'done' && <PainSection key={JSON.stringify(s.pain ?? null)} s={s} busy={busy} onSave={(pain) => update({ pain })} />}
      {s.status === 'done' && <SessionMuscles s={s} />}

      {s.endurance?.stravaId && (
        <p>
          <a href={`https://www.strava.com/activities/${s.endurance.stravaId}`} target="_blank" rel="noreferrer">
            Auf Strava ansehen ↗
          </a>
        </p>
      )}

      {s.status !== 'done' && <StravaChoice s={s} onChange={(v) => update({ strava: v })} />}
      {s.status === 'done' && s.source !== 'strava' && (
        <p className="muted">Zu Strava hochladen: {uploadsToStrava(s, config) ? 'ja' : 'nein'}{s.strava !== undefined ? ' (für diese Einheit festgelegt)' : ''}</p>
      )}

      {err && <p className="error">{err}</p>}
      <div className="actions">
        {s.status !== 'done' && workoutKind(s, config) && (
          <button className="btn primary start-workout" onClick={() => start(s)}>
            Workout starten
            <small>{s.finger?.blocks.some((b) => b.mode === 'pull') ? 'Tindeq mit Live-Kraftkurve' : WORKOUT_HINT[workoutKind(s, config)!]}</small>
          </button>
        )}
        {s.status === 'planned' && short && (
          <button className="btn" onClick={() => start(s, true)}>
            Kurzfassung starten, ca. {short.durationMin} min
          </button>
        )}
        {s.status === 'planned' && (
          <button className="btn" disabled={busy} onClick={() => update({ status: 'done' })}>
            ✓ Als erledigt markieren
          </button>
        )}
        <button className="btn" onClick={() => go(`bearbeiten/${encodeURIComponent(s.id)}`)}>
          Bearbeiten
        </button>
        {s.source !== 'strava' && (
          <button
            className="btn danger"
            disabled={busy}
            onClick={() => confirm('Einheit löschen?') && run(async () => (await remove(s), back()))}
          >
            Löschen
          </button>
        )}
      </div>
      {sheet}
    </div>
  )
}

/** Bibliotheks-Übung über code, sonst über den Namen (z.B. "Lateral Step-down links") */
const libraryOf = (e: Exercise) => (e.code && exDef(e.code)) || matchExercise(e.name)

/** Zeitübungen: geplante Sätze gelten je Seite, gespeicherte zählen beide Seiten (2 = einmal je Seite, 4 = zweimal je Seite). */
const setsText = (e: Exercise, planned: boolean, perSide?: boolean) => {
  const each = planned ? e.sets! : e.sets! / 2
  if (e.durationSec && !sideOf(e.name) && Number.isInteger(each) && (perSide ?? (!planned && e.sets === 2))) return each === 1 ? 'je Seite' : `${each}× je Seite`
  return `${e.sets} ${e.sets === 1 ? 'Satz' : 'Sätze'}`
}

/** Übung einer Einheit: Kästchen hakt ab, der Rest öffnet die Übungsbibliothek (falls die Übung dort steht). */
function ExerciseRow({ e: raw, planned, disabled, onToggle }: { e: Exercise; planned: boolean; disabled: boolean; onToggle: () => void }) {
  const e = normHold(raw)
  const d = libraryOf(e)
  const box = <input type="checkbox" checked={!!e.done} disabled={disabled} onChange={onToggle} aria-label={`${e.name} erledigt`} />
  const text = (
    <span className="ex-text">
      <strong>{e.name}</strong>
      <span className="sub">
        {e.setsDetail?.length
          ? e.setsDetail.map(setText).join(' · ') + (e.rir !== undefined ? ` · ${e.rir >= 3 ? '3+' : e.rir} in Reserve` : '') + (e.warmup?.length ? ` · aufgewärmt mit ${e.warmup.map(setText).join(', ')}` : '')
          : [e.sets && (e.sets > 1 || !e.durationSec || (planned && d?.perSide && !sideOf(e.name))) && setsText(e, planned, d ? !!d.perSide : undefined), e.reps && `${e.reps} Wdh.`, e.durationSec && fmtSec(e.durationSec), e.load].filter(Boolean).join(' · ')}
      </span>
      {e.pain !== undefined && <span className={`sub ${e.pain >= 3 ? 'warn' : ''}`}>Schmerz {e.pain}/10</span>}
      {e.notes && <span className="sub">{e.notes}</span>}
    </span>
  )
  if (!d)
    return (
      <label className="card exercise">
        {box}
        {text}
      </label>
    )
  return (
    <div className="card exercise linked">
      <label className="ex-check">{box}</label>
      <button className="ex-open" onClick={() => go(`uebungen/${d.id}`, { keepScroll: true })}>
        <Sketch {...sketchOf(d)} size={56} />
        {text}
        <span className="ex-chevron" aria-hidden="true">›</span>
      </button>
    </div>
  )
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="stat">
    <span className="label">{label}</span>
    <span className="value">{value}</span>
  </div>
)

export const blockSummary = (b: FingerBlock) =>
  [
    b.mode === 'pull' ? 'Tindeq' : b.mode === 'lift' ? 'Crimpblock' : 'Hang',
    holdOf(b.device, b.hold)?.name ?? b.grip,
    !holdOf(b.device, b.hold) && b.edgeMm && `${b.edgeMm} mm`,
    holdOf(b.device, b.hold) && b.grip !== holdOf(b.device, b.hold)!.grip && b.grip,
    b.hand !== 'both' &&
      ({ alternate: 'einarmig abwechselnd', left: 'links', right: 'rechts', each: 'L + R je Wdh.', eachSet: 'Satz L, dann R' } as Record<string, string>)[b.hand],
    `${b.sets}×${b.reps} à ${b.hangSec}s / ${b.restSec}s Pause`,
    b.sets > 1 && `${fmtSec(b.setRestSec)} Satzpause`,
    b.test && (b.test === 'cf' ? 'CF-Test' : 'Max-Test'),
    b.pct && `${b.pct} % ${refLabel(b.pctOf)}${b.refGrip ? ` (${b.refGrip})` : ''}${b.balanced ? ' der schwächeren Hand' : ''}`,
    b.targetKg && `Ziel ${b.targetKg} kg`,
    (b.kgL || b.kgR) && `${b.mode === 'pull' ? 'Ziel ' : ''}L ${b.kgL ?? '–'} kg / R ${b.kgR ?? '–'} kg`,
    b.addedKg ? `${b.addedKg > 0 ? '+' : ''}${b.addedKg} kg Zusatz` : undefined,
  ]
    .filter(Boolean)
    .join(' · ')

/** Schmerzwerte zeigen und nachtragen. */
function PainSection({ s, busy, onSave }: { s: Session; busy: boolean; onSave: (p: Pain | undefined) => void }) {
  const [open, setOpen] = useState(false)
  const [p, setP] = useState<Pain>(s.pain ?? {})
  const given = (Object.keys(PAIN_LABEL) as PainKey[]).filter((k) => s.pain?.[k] !== undefined)
  const areas = [...new Set([...painAreas(s), ...(loadsKnee(s) ? (['knee1h', 'kneeNext'] as const) : []), ...given])]
  if (!areas.length) return null
  return (
    <section>
      <h3>Schmerz</h3>
      {given.length > 0 && !open && <p>{given.map((k) => `${PAIN_LABEL[k]} ${s.pain![k]}/10`).join(' · ')}</p>}
      {open ? (
        <>
          <PainInput areas={areas} value={p} onChange={setP} />
          <div className="actions">
            <button className="btn small primary" disabled={busy} onClick={() => onSave(Object.keys(p).length ? p : undefined)}>
              Speichern
            </button>
            <button className="btn small" onClick={() => (setP(s.pain ?? {}), setOpen(false))}>
              Abbrechen
            </button>
          </div>
        </>
      ) : (
        <button className="btn small" onClick={() => setOpen(true)}>
          {given.length ? 'Ändern' : 'Eintragen'}
        </button>
      )}
    </section>
  )
}

/** Messwerte mit Kraftkurven: neue Einheiten haben die Kurven in einer eigenen Datei, alte noch in der Einheit. */
function useCurves(s: Session): { results: FingerResult[]; missing: boolean } {
  const { loadCurves } = useStore()
  const [curves, setCurves] = useState<Record<string, number[]> | null>(null)
  const [missing, setMissing] = useState(false)
  const own = !!s.finger?.curves
  useEffect(() => {
    if (!own) return
    let alive = true
    loadCurves(s.id).then(
      (c) => alive && (setCurves(c), setMissing(!c)),
      () => alive && setMissing(true),
    )
    return () => {
      alive = false
    }
  }, [own, s.id, loadCurves])
  const results = s.finger?.results ?? []
  return { results: curves ? results.map((r) => ({ ...r, curve: r.curve ?? curves[curveKey(r)] })) : results, missing }
}

function FingerDetail({ s }: { s: Session }) {
  const { config, saveConfig } = useStore()
  const { results, missing } = useCurves(s)
  const f = { ...s.finger!, results }
  // Geplant: Ziellasten mit dem aktuellen Profil anzeigen
  const blocks = s.status === 'done' ? f.blocks : resolveBlocks(f.blocks, config.finger)
  const tests = s.status === 'done' ? evaluateTests(f.blocks, f.results ?? [], s.date, s.id) : []
  const taken = (config.finger?.history ?? []).some((h) => h.sessionId === s.id)
  // Arbeitssätze zuerst, Aufwärmen eingeklappt
  const numbered = blocks.map((b, i) => ({ b, i }))
  const main = numbered.filter((x) => !isWarmup(x.b))
  const warm = numbered.filter((x) => isWarmup(x.b))
  const card = (b: FingerBlock, i: number) => {
    const res = (f.results ?? []).filter((r) => r.block === i)
    const peak = res.length ? Math.max(...res.map((r) => r.peakKg)) : 0
    const avg = res.length ? res.reduce((a, r) => a + r.avgKg, 0) / res.length : 0
    return (
      <div key={i} className="card block">
        <strong>{b.name}</strong>
        <span className="sub">{blockSummary(b)}</span>
        <GripSketch device={b.device} hold={b.hold} grip={b.grip} height={90} />
        {b.notes && <span className="sub">{b.notes}</span>}
        {res.length > 0 && (
          <>
            <span className="sub">
              Peak {peak.toFixed(1)} kg · Ø {avg.toFixed(1)} kg über {res.length} Wdh.
            </span>
            <div className="reps">
              {res.map((r, j) => (
                <div key={j} className="rep">
                  {r.curve && <ForceCurve curve={r.curve} target={b.targetKg} height={40} />}
                  <span>
                    S{r.set + 1}/W{r.rep + 1}
                    {r.hand && r.hand !== 'both' ? (r.hand === 'left' ? ' L' : ' R') : ''}: {r.peakKg.toFixed(1)} kg
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    )
      }
  return (
    <section>
      <h3>Fingerkraft-Blöcke</h3>
      {missing && <p className="hint">Die Kraftkurven konnten nicht geladen werden. Mit Netz erneut öffnen.</p>}
      {tests.length > 0 && (
        <div className="card block">
          <strong>Testergebnis</strong>
          {tests.map((t, i) => (
            <span key={i} className="sub">
              {t.kind === 'cf' ? 'Critical Force' : 'Maximalkraft'} {t.ref ? `${refName(t.ref)} ` : ''}{t.hand === 'left' ? 'links' : 'rechts'}: <b>{t.kg.toFixed(1)} kg</b>
              {t.wPrime !== undefined && ` · W′ ${t.wPrime} kg·s`}
              {t.kind === 'cf' && (() => {
                const mvc = tests.find((x) => x.kind === 'mvc' && x.hand === t.hand && x.ref === t.ref)?.kg ?? (t.ref ? undefined : t.hand === 'left' ? config.finger?.mvcL : config.finger?.mvcR)
                return mvc ? ` · ${Math.round((t.kg / mvc) * 100)} % der Maximalkraft` : ''
              })()}
            </span>
          ))}
          {f.blocks.map((b, bi) =>
            b.test !== 'cf'
              ? null
              : (['left', 'right'] as const).map((hand) => {
                  const reps = (f.results ?? []).filter((r) => r.block === bi && (r.hand === hand || (r.hand === 'both' && b.hand === hand))).sort((a, c) => a.set - c.set || a.rep - c.rep)
                  const t = tests.find((x) => x.kind === 'cf' && x.hand === hand && x.ref === (refKey(b) === 'default' ? undefined : refKey(b)))
                  if (!reps.length || !t) return null
                  const mvc = tests.find((x) => x.kind === 'mvc' && x.hand === hand && x.ref === t.ref)?.kg ?? (t.ref ? undefined : hand === 'left' ? config.finger?.mvcL : config.finger?.mvcR)
                  return (
                    <div key={`${bi}-${hand}`} className="cf-block">
                      <b>
                        CF-Verlauf {hand === 'left' ? 'links' : 'rechts'} · {reps.length} Wdh.
                      </b>
                      <CfChart reps={reps} hangSec={b.hangSec} restSec={b.restSec} cf={t.kg} mvc={mvc} />
                      <span className="sub muted">
                        Start {reps[0].peakKg.toFixed(1)} kg → letzte 6 Wdh. Ø {t.kg.toFixed(1)} kg. Orange Fläche über der CF = W′ ({t.wPrime} kg·s). Punkte = Ø pro Wdh.
                      </span>
                    </div>
                  )
                }),
          )}
          {taken ? (
            <span className="sub muted">Ins Fingerkraft-Profil übernommen (Einstellungen).</span>
          ) : (
            <button className="btn small" onClick={() => saveConfig({ ...config, finger: applyTests(config.finger, tests, f.blocks.find((b) => b.test && refKey(b) === 'default')?.edgeMm) })}>
              Ins Fingerkraft-Profil übernehmen
            </button>
          )}
        </div>
      )}
      {main.map((x) => card(x.b, x.i))}
      {warm.length > 0 && (
        <details className="warm">
          <summary>
            Aufwärmen ({warm.length} {warm.length === 1 ? 'Block' : 'Blöcke'})
          </summary>
          {warm.map((x) => card(x.b, x.i))}
        </details>
      )}
    </section>
  )
}

function ProblemsDetail({ s }: { s: Session }) {
  const p = s.problems!
  const sends = p.filter((x) => x.sent)
  const unit = s.type === 'rope' ? 'Routen' : 'Boulder'
  return (
    <section>
      <h3>{unit}</h3>
      <p className="muted">
        {sends.length} von {p.length} geschafft{withBlocks(p) > 0 && ` · ${withBlocks(p)} mit Blocks`}
      </p>
      {p.map((x, i) => (
        <ProblemRow key={i} p={x} />
      ))}
      {p.length > 1 && <SessionSummary problems={p} />}
    </section>
  )
}
