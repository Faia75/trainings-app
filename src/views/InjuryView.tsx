import { useEffect, useMemo, useState } from 'react'
import { DateLines } from '../components/Charts'
import { ExerciseProgress } from '../components/ExerciseProgress'
import { PartCharts } from '../components/PartCharts'
import { addDays, shortDate, today, WEEKDAYS } from '../lib/dates'
import { exerciseSteps, exKey, type ExStep } from '../lib/exerciseLog'
import { EXERCISES, exDef, matchExercise } from '../lib/exercises'
import {
  answersOf,
  answerText,
  BASE_QUESTIONS,
  doneDays,
  EVERY_LABEL,
  EXERCISE_IDEAS,
  fromLibrary,
  KIND_LABEL,
  ownSessions,
  partLabel,
  PARTS,
  QUESTION_IDEAS,
  rehabSession,
  rehabText,
  toExercises,
} from '../lib/injuries'
import { back, go, useRoute } from '../lib/router'
import { newId, useStore } from '../lib/store'
import type { BodyPart, Injury, InjuryQuestion, RehabExercise } from '../lib/types'

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
const daysText = (d: number[]) => (d.length === 7 ? 'täglich' : d.length ? [...d].sort().map((x) => WEEKDAYS[x]).join(', ') : 'kein Tag gewählt')

/** Liste aller Verletzungen, für die Auswertung. */
export function InjuryList() {
  const { config } = useStore()
  const list = [...(config.injuries ?? [])].sort((a, b) => Number(!!a.healed) - Number(!!b.healed) || b.since.localeCompare(a.since))
  return (
    <section>
      <h3>Verletzungen</h3>
      {!list.length && <p className="muted">Leg eine Verletzung oder Schwachstelle an: mit deinen Physio-Übungen, den Wochentagen und eigenen Fragen. Die App fragt dann auf „Heute“ danach.</p>}
      {list.map((i) => (
        <button key={i.id} className="card injury" onClick={() => go(`reha/${encodeURIComponent(i.id)}`)}>
          <span>
            <b>🩹 {i.name}</b>
            <span className="sub">
              {i.healed ? `verheilt am ${shortDate(i.healed)}` : `seit ${shortDate(i.since)} · ${i.exercises.length} ${i.exercises.length === 1 ? 'Übung' : 'Übungen'}, ${i.questions.length} ${i.questions.length === 1 ? 'Frage' : 'Fragen'}`}
            </span>
          </span>
          <span className="muted">›</span>
        </button>
      ))}
      <button className="btn small" onClick={() => go('reha/neu')}>
        + Verletzung
      </button>
    </section>
  )
}

/** Seite #/reha/<id>: Verlauf einer Verletzung. #/reha/neu und #/reha/<id>/bearbeiten: Formular. */
export function InjuryView({ id, edit }: { id?: string; edit?: boolean }) {
  const { config, saveConfig, sessions, checks, ensureRange } = useStore()
  useEffect(() => {
    void ensureRange(addDays(today(), -182), today())
  }, [ensureRange])
  const [busy, setBusy] = useState(false)
  const all = config.injuries ?? []
  const i = all.find((x) => x.id === id)
  const put = async (next: Injury) => {
    setBusy(true)
    try {
      await saveConfig({ ...config, injuries: all.some((x) => x.id === next.id) ? all.map((x) => (x.id === next.id ? next : x)) : [...all, next] })
    } finally {
      setBusy(false)
    }
  }
  const steps = useMemo(() => {
    if (!i) return []
    const plan = { ...rehabSession(i, i.exercises, '9999-12-31', 'plan', 'planned'), exercises: toExercises(i.exercises) }
    return exerciseSteps([plan], sessions, checks, i.part)
  }, [i, sessions, checks])

  if (id === 'neu' || (i && edit)) return <InjuryEditor key={id} injury={i} busy={busy} onSave={async (x) => (await put(x), i ? back() : go(`reha/${encodeURIComponent(x.id)}`))} onDelete={i && (async () => (await saveConfig({ ...config, injuries: all.filter((x) => x.id !== i.id) }), go('gesundheit/physio')))} />
  if (!i) return <div className="page"><p className="muted">Diese Verletzung gibt es nicht mehr.</p></div>

  const apply = (e: RehabExercise, s: ExStep) => put({ ...i, exercises: i.exercises.map((x) => (x.id === e.id ? { ...x, reps: s.next?.reps ?? x.reps, kg: s.next?.kg ?? x.kg } : x)) })
  const t = today()
  return (
    <div className="page injury-page">
      <h2>🩹 {i.name}</h2>
      <p className="muted">
        {partLabel(i.part)} · seit {shortDate(i.since)}
        {i.healed && ` · verheilt am ${shortDate(i.healed)}`}
      </p>
      {i.note && <p className="plan-rules">{i.note}</p>}
      <div className="actions">
        <button className="btn small" onClick={() => go(`reha/${encodeURIComponent(i.id)}/bearbeiten`)}>
          Bearbeiten
        </button>
        <button className="btn small" disabled={busy} onClick={() => put({ ...i, healed: i.healed ? undefined : t })}>
          {i.healed ? 'Wieder aktiv' : 'Verheilt'}
        </button>
      </div>
      <div className="cols">
        {i.exercises.length > 0 && (
          <section>
            <h3>Übungen</h3>
            <div className="card next-block rehab-ex">
              {i.exercises.map((e) => {
                const s = steps.find((x) => x.key === exKey({ name: e.name, code: e.code }))
                const n = doneDays(e, sessions, t)
                return (
                  <div key={e.id} className="rehab-row">
                    <span>
                      <b>{e.name}</b>
                      <span className="sub">
                        {[rehabText(e), daysText(e.days)].filter(Boolean).join(' · ')}
                      </span>
                      {s && <span className="sub">{s.change === 'same' ? `Bleibt: ${s.why}` : `${s.change === 'up' ? 'Mehr' : 'Weniger'} möglich (${s.to}): ${s.why}`}</span>}
                      {s && s.change !== 'same' && (
                        <button className="btn small" disabled={busy} onClick={() => apply(e, s)}>
                          Auf {s.to} ändern
                        </button>
                      )}
                    </span>
                    <span className={`rehab-n ${n >= e.days.length && n ? 'ok' : ''}`}>
                      {n}/{e.days.length}
                    </span>
                  </div>
                )
              })}
            </div>
            <p className="hint">Rechts: gemacht in den letzten 7 Tagen. Mehr Last sprichst du zuerst mit der Physio ab.</p>
          </section>
        )}
        <Answers injury={i} />
        <PartCharts part={i.part} />
        <ExerciseProgress sessions={ownSessions(i, sessions)} title="Verlauf der Übungen" />
      </div>
    </div>
  )
}

export function Answers({ injury }: { injury: Injury }) {
  const { checks } = useStore()
  if (!injury.questions.length) return null
  return (
    <section>
      <h3>Deine Fragen</h3>
      {injury.questions.map((q) => {
        const a = answersOf(q, checks, injury.part)
        const chart = (q.kind === 'scale' || q.kind === 'number') && a.length > 1
        return (
          <div key={q.id} className="card">
            <b>{q.text}</b>
            <span className="sub">{EVERY_LABEL[q.every]}</span>
            {chart ? (
              <DateLines series={[{ key: q.id, label: q.unit ?? 'Schmerz', color: '#ec4899', points: a.map((x) => ({ date: x.date, value: Number(x.value) })) }]} unit={q.unit ?? '/10'} {...(q.kind === 'scale' ? { min: 0, max: 10, digits: 0 } : {})} />
            ) : a.length ? (
              <div className="answers">
                {a.slice(-6).reverse().map((x) => (
                  <span key={x.date}>
                    <span className="muted">{shortDate(x.date)}</span> {answerText(q, x.value)}
                  </span>
                ))}
              </div>
            ) : (
              <p className="muted">Noch keine Antwort.</p>
            )}
          </div>
        )
      })}
    </section>
  )
}

const num = (v: string) => (v === '' || Number.isNaN(Number(v)) ? undefined : Number(v))

function InjuryEditor({ injury, busy, onSave, onDelete }: { injury?: Injury; busy: boolean; onSave: (i: Injury) => void; onDelete?: () => void }) {
  const { query: preset } = useRoute() // Vorschlag von «Heute»: Stelle, Name und Beginn
  const [i, setI] = useState<Injury>(() => injury ?? { id: newId(), name: preset.get('name') ?? '', part: PARTS.find((p) => p.key === preset.get('part'))?.key ?? 'knee', since: preset.get('seit') ?? today(), exercises: [], questions: BASE_QUESTIONS.map((q) => ({ ...q, id: newId() })) })
  const upd = (p: Partial<Injury>) => setI((x) => ({ ...x, ...p }))
  const updEx = (id: string, p: Partial<RehabExercise>) => upd({ exercises: i.exercises.map((e) => (e.id === id ? { ...e, ...p } : e)) })
  const updQ = (id: string, p: Partial<InjuryQuestion>) => upd({ questions: i.questions.map((q) => (q.id === id ? { ...q, ...p } : q)) })
  const rename = (e: RehabExercise, name: string) => {
    // Name aus der Bibliothek: Standardwerte übernehmen, sonst nur den Bezug für Skizze und Verlauf
    const d = EXERCISES.find((x) => x.name === name)
    updEx(e.id, d ? { ...fromLibrary(d.id)! } : { name, code: matchExercise(name)?.id })
  }
  const exIdeas = EXERCISE_IDEAS[i.part].filter((id) => !i.exercises.some((e) => e.code === id))
  const qIdeas = QUESTION_IDEAS[i.part].filter((q) => !i.questions.some((x) => x.text === q.text))
  const clean = (): Injury => ({ ...i, name: i.name.trim() || partLabel(i.part), exercises: i.exercises.filter((e) => e.name.trim()), questions: i.questions.filter((q) => q.text.trim()) })
  return (
    <div className="page form injury-edit">
      <h2>{injury ? 'Verletzung bearbeiten' : 'Neue Verletzung'}</h2>
      <label>
        Körperstelle
        <select value={i.part} onChange={(e) => upd({ part: e.target.value as BodyPart })}>
          {PARTS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Name
        <input value={i.name} placeholder={`${partLabel(i.part)} links`} onChange={(e) => upd({ name: e.target.value })} />
      </label>
      <label>
        Seit
        <input type="date" value={i.since} onChange={(e) => e.target.value && upd({ since: e.target.value })} />
      </label>
      <label>
        Diagnose, Absprachen mit der Physio
        <textarea rows={3} value={i.note ?? ''} onChange={(e) => upd({ note: e.target.value || undefined })} />
      </label>

      <h3>Übungen</h3>
      <datalist id="reha-uebungen">
        {EXERCISES.map((e) => (
          <option key={e.id} value={e.name} />
        ))}
      </datalist>
      {i.exercises.map((e) => (
        <div key={e.id} className="card editor-block">
          <div className="row">
            <input aria-label="Name der Übung" placeholder="Übung" list="reha-uebungen" value={e.name} onChange={(x) => rename(e, x.target.value)} />
            <button className="icon" aria-label={`${e.name || 'Übung'} entfernen`} onClick={() => upd({ exercises: i.exercises.filter((x) => x.id !== e.id) })}>
              ✕
            </button>
          </div>
          <div className="grid4">
            {(['sets', 'reps', 'sec', 'kg'] as const).map((k) => (
              <label key={k}>
                {{ sets: 'Sätze', reps: 'Wdh.', sec: 'Sek.', kg: 'kg' }[k]}
                <input type="number" inputMode="decimal" min={0} step="any" value={e[k] ?? ''} onChange={(x) => updEx(e.id, { [k]: num(x.target.value) })} />
              </label>
            ))}
          </div>
          <div className="day-chips" role="group" aria-label="Wochentage">
            {ALL_DAYS.map((d) => {
              const on = e.days.includes(d)
              return (
                <button key={d} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => updEx(e.id, { days: on ? e.days.filter((x) => x !== d) : [...e.days, d].sort() })}>
                  {WEEKDAYS[d]}
                </button>
              )
            })}
          </div>
          <label className="check">
            <input type="checkbox" checked={!!e.each} onChange={(x) => updEx(e.id, { each: x.target.checked || undefined })} /> links und rechts einzeln
          </label>
          <input aria-label="Hinweis zur Übung" placeholder="Hinweis zur Ausführung" value={e.note ?? ''} onChange={(x) => updEx(e.id, { note: x.target.value || undefined })} />
        </div>
      ))}
      <div className="trk-chips wrap">
        {exIdeas.map((id) => (
          <button key={id} type="button" onClick={() => upd({ exercises: [...i.exercises, { id: newId(), days: [0, 2, 4], ...fromLibrary(id)! }] })}>
            + {exDef(id)!.name}
          </button>
        ))}
        <button type="button" onClick={() => upd({ exercises: [...i.exercises, { id: newId(), name: '', days: [0, 2, 4] }] })}>
          + Eigene Übung
        </button>
      </div>

      <h3>Fragen</h3>
      <p className="hint">Nach Schmerz an dieser Stelle fragt die App schon im Tages-Check und nach belastenden Einheiten. Hier kommen Fragen dazu, an denen du Fortschritt merkst.</p>
      {i.questions.map((q) => (
        <div key={q.id} className="card editor-block">
          <div className="row">
            <input aria-label="Frage" placeholder="Frage" value={q.text} onChange={(e) => updQ(q.id, { text: e.target.value })} />
            <button className="icon" aria-label={`${q.text || 'Frage'} entfernen`} onClick={() => upd({ questions: i.questions.filter((x) => x.id !== q.id) })}>
              ✕
            </button>
          </div>
          <div className="grid2q">
            <select aria-label="Antwort" value={q.kind} onChange={(e) => updQ(q.id, { kind: e.target.value as InjuryQuestion['kind'] })}>
              {Object.entries(KIND_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            <select aria-label="Wie oft" value={q.every} onChange={(e) => updQ(q.id, { every: e.target.value as InjuryQuestion['every'] })}>
              {Object.entries(EVERY_LABEL).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          {q.kind === 'number' && <input aria-label="Einheit" placeholder="Einheit, z.B. cm" value={q.unit ?? ''} onChange={(e) => updQ(q.id, { unit: e.target.value || undefined })} />}
        </div>
      ))}
      <div className="trk-chips wrap">
        {qIdeas.map((q) => (
          <button key={q.text} type="button" onClick={() => upd({ questions: [...i.questions, { ...q, id: newId() }] })}>
            + {q.text}
          </button>
        ))}
        <button type="button" onClick={() => upd({ questions: [...i.questions, { id: newId(), text: '', kind: 'scale', every: 'week' }] })}>
          + Eigene Frage
        </button>
      </div>

      <div className="actions">
        <button className="btn primary" disabled={busy} onClick={() => onSave(clean())}>
          Speichern
        </button>
        <button className="btn" onClick={() => back()}>
          Abbrechen
        </button>
        {onDelete && (
          <button className="btn danger" disabled={busy} onClick={() => confirm(`„${i.name}“ löschen? Gemachte Einheiten bleiben erhalten. Ist die Verletzung vorbei, wähle besser „Verheilt“.`) && onDelete()}>
            Löschen
          </button>
        )}
      </div>
    </div>
  )
}
