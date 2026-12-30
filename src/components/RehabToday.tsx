import { useState } from 'react'
import { clockOf, dayLabel, today } from '../lib/dates'
import { activeInjuries, addToSession, answersOf, answerText, dueExercises, dueQuestions, rehabSession, rehabText } from '../lib/injuries'
import type { DayCheck } from '../lib/readiness'
import { go } from '../lib/router'
import { newId, useStore } from '../lib/store'
import { startWorkout } from '../lib/workout'
import type { BodyPart, Injury, InjuryQuestion } from '../lib/types'
import { PainScale } from './PainInput'

/** Reha auf "Heute": fällige Übungen zum Abhaken und eigene Fragen, je Verletzung eine Karte. */
export function RehabToday({ check, onCheck }: { check: DayCheck; onCheck: (c: DayCheck) => void }) {
  const { config, sessions, checks } = useStore()
  const t = today()
  const list = activeInjuries(config)
    .map((i) => ({ i, ex: dueExercises(i, sessions, t), qs: dueQuestions(i, checks, t) }))
    .filter((x) => x.ex.length || x.qs.length)
  if (!list.length) return null
  return (
    <section>
      <h3>Reha</h3>
      {list.map(({ i, ex, qs }) => (
        <div key={i.id} className="card rehab-card">
          <button className="today-open" onClick={() => go(`reha/${encodeURIComponent(i.id)}`)}>
            <b>🩹 {i.name}</b> <span className="muted small">Verlauf ›</span>
          </button>
          {ex.length > 0 && <Exercises key={ex.map((e) => e.id).join()} injury={i} due={ex} />}
          {qs.map((q) => (
            <Question key={q.id} part={i.part} q={q} value={check.answers?.[q.id]} last={answersOf(q, checks, i.part).filter((a) => a.date < t).pop()} onChange={(v) => onCheck({ ...check, answers: setAnswer(check.answers, q.id, v) })} />
          ))}
        </div>
      ))}
    </section>
  )
}

const setAnswer = (a: DayCheck['answers'], id: string, v: number | string | undefined) => {
  const next = { ...a }
  if (v === undefined || v === '') delete next[id]
  else next[id] = v
  return next
}

function Exercises({ injury, due }: { injury: Injury; due: Injury['exercises'] }) {
  const { config, sessions, save } = useStore()
  const [on, setOn] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const t = today()
  const picked = on.length ? due.filter((e) => on.includes(e.id)) : due
  const finish = async () => {
    setBusy(true)
    try {
      const s = { ...rehabSession(injury, picked, t, newId(), 'done'), time: clockOf(Date.now()) }
      const before = sessions.find((x) => x.date === t && x.injuryId === injury.id && x.status === 'done')
      if (before) await save(addToSession(before, s), before)
      else await save(s)
    } finally {
      setBusy(false)
    }
  }
  const start = async () => {
    setBusy(true)
    try {
      const s = rehabSession(injury, picked, t, newId(), 'planned')
      await save(s)
      startWorkout(s, config, sessions)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {due.map((e) => {
        const sel = on.includes(e.id)
        return (
          <button key={e.id} className="habit" aria-pressed={sel} onClick={() => setOn(sel ? on.filter((x) => x !== e.id) : [...on, e.id])}>
            <span className="habit-box">{sel ? '✓' : ''}</span>
            <span>
              <b>{e.name}</b>
              <span className="sub">{[rehabText(e), e.note].filter(Boolean).join(' · ')}</span>
            </span>
            <span />
          </button>
        )
      })}
      <div className="actions">
        <button className="btn small" disabled={busy} onClick={finish}>
          {on.length && on.length < due.length ? `${on.length} von ${due.length} erledigt` : due.length > 1 ? 'Alles erledigt' : 'Erledigt'}
        </button>
        <button className="btn small" disabled={busy} onClick={start}>
          ▶ Mit Timer
        </button>
      </div>
    </>
  )
}

/** Eine Frage mit passender Eingabe. */
export function Question({ part, q, value, last, onChange }: { part?: BodyPart; q: InjuryQuestion; value?: number | string; last?: { date: string; value: number | string }; onChange: (v: number | string | undefined) => void }) {
  const hint = last && <span className="sub">zuletzt {answerText(q, last.value)} ({dayLabel(last.date)})</span>
  if (q.kind === 'scale')
    return (
      <div className="rehab-q">
        <PainScale part={part} label={q.text} value={value as number | undefined} onChange={onChange} />
        {hint}
      </div>
    )
  const options: [number, string][] = q.kind === 'better' ? [[-1, 'schlechter'], [0, 'gleich'], [1, 'besser']] : [[1, 'Ja'], [0, 'Nein']]
  return (
    <div className="rehab-q">
      <span>{q.text}</span>
      {hint}
      {q.kind === 'better' || q.kind === 'yesno' ? (
        <div className="seg" role="group" aria-label={q.text}>
          {options.map(([v, l]) => (
            <button key={v} className={value === v ? 'on' : ''} aria-pressed={value === v} onClick={() => onChange(value === v ? undefined : v)}>
              {l}
            </button>
          ))}
        </div>
      ) : q.kind === 'number' ? (
        <span className="rehab-num">
          <input type="number" inputMode="decimal" step="any" aria-label={q.text} defaultValue={value ?? ''} onBlur={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} /> {q.unit}
        </span>
      ) : (
        <input aria-label={q.text} defaultValue={value ?? ''} onBlur={(e) => onChange(e.target.value.trim())} />
      )}
    </div>
  )
}
