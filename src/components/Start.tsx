import { useState } from 'react'
import { typeInfo } from '../lib/categories'
import { addDays, shortDate, today } from '../lib/dates'
import { exKey, isLeg } from '../lib/exerciseLog'
import { KNEE_HINT, painLabel } from '../lib/injuries'
import { advise, applyAdvice, limitsOf, type Advice, type DayCheck } from '../lib/readiness'
import { isLegStrength } from '../lib/recovery'
import { painfulExercises, type PainfulExercise } from '../lib/sets'
import { useStore } from '../lib/store'
import type { Session } from '../lib/types'
import { adapted, startWorkout } from '../lib/workout'
import { Sheet } from '../views/StrengthLog'
import { QuickPain } from './QuickPain'

type Part = 'finger' | 'knee'
/** Welche Angabe aus dem Tages-Check diese Einheit wirklich braucht. */
export const concerns = (s: Session): Part[] => {
  if (['boulder', 'board', 'rope', 'finger', 'campus'].includes(s.type)) return ['finger']
  return isLegStrength(s) || (s.type === 'strength' && !!s.exercises?.some((e) => isLeg(exKey(e)))) ? ['knee'] : []
}

type Choice = 'omit' | 'shallow' | 'same'
interface Pending {
  s: Session
  short: boolean
  parts: Part[]
  painful: PainfulExercise[]
}

/**
 * Training starten. Fehlt eine nötige Angabe oder hat eine Übung letztes Mal geschmerzt, fragt vorher ein Blatt danach,
 * sonst geht es sofort los. checkState: Entwurf der Seite «Heute», damit nichts doppelt gespeichert wird.
 */
export function useStarter(checkState?: [DayCheck, (c: DayCheck) => void]) {
  const { config, sessions, checks, saveCheck, save } = useStore()
  const [ask, setAsk] = useState<Pending | null>(null)
  const t = today()
  const check: DayCheck = checkState?.[0] ?? checks[t] ?? {}
  const setCheck = (c: DayCheck) => (checkState ? checkState[1](c) : void saveCheck(t, c))
  const start = (s: Session, short = false) => {
    const parts = s.date === t ? concerns(s).filter((p) => check[p] === undefined) : []
    const painful = painfulExercises(adapted(s, { short }), sessions, limitsOf(config).exercise)
    if (!parts.length && !painful.length) return startWorkout(s, config, sessions, { short })
    setAsk({ s, short, parts, painful })
  }
  const begin = (s: Session, choices: Record<number, Choice>) => {
    const of = (c: Choice) => Object.entries(choices).flatMap(([i, x]) => (x === c ? [Number(i)] : []))
    startWorkout(s, config, sessions, { short: ask!.short, omit: of('omit'), shallow: of('shallow') })
  }
  const sheet = ask && (
    <StartSheet
      ask={ask}
      check={check}
      setCheck={setCheck}
      adviceFor={(c) => (c.keep?.includes(ask.s.id) ? null : advise(ask.s, c, sessions, config, checks))}
      yesterday={checks[addDays(t, -1)]}
      onClose={() => setAsk(null)}
      onStart={(choices) => begin(ask.s, choices)}
      onAccept={async (a, choices) => {
        const next = applyAdvice(ask.s, a, sessions, config)
        await save(next, ask.s)
        if (a.action !== 'postpone') setCheck({ ...check, keep: [...(check.keep ?? []), ask.s.id] })
        if (a.action === 'skip' || a.action === 'postpone') setAsk(null)
        else begin(next, choices)
      }}
    />
  )
  return { start, sheet }
}

function StartSheet({
  ask,
  check,
  setCheck,
  adviceFor,
  yesterday,
  onClose,
  onStart,
  onAccept,
}: {
  ask: Pending
  check: DayCheck
  setCheck: (c: DayCheck) => void
  adviceFor: (c: DayCheck) => Advice | null
  yesterday?: DayCheck
  onClose: () => void
  onStart: (c: Record<number, Choice>) => void
  onAccept: (a: Advice, c: Record<number, Choice>) => Promise<void>
}) {
  const [choices, setChoices] = useState<Record<number, Choice>>({})
  const [busy, setBusy] = useState(false)
  const missing = ask.parts.some((p) => check[p] === undefined) || ask.painful.some((p) => !choices[p.index])
  const found = ask.parts.length && !ask.parts.some((p) => check[p] === undefined) ? adviceFor(check) : null
  const advice = found?.action ? found : null
  const stop = advice?.action === 'skip' || advice?.action === 'postpone'
  return (
    <Sheet title={`${typeInfo(ask.s.type).label} starten`} onClose={onClose}>
      {ask.parts.map((p) => (
        <QuickPain key={p} part={p} label={`${painLabel(p)} heute`} hint={p === 'knee' ? KNEE_HINT : undefined} value={check[p]} yesterday={yesterday?.[p]} onChange={(v) => setCheck({ ...check, [p]: v })} />
      ))}
      {ask.painful.map((p) => (
        <div key={p.index} className="quick-pain">
          <span>
            {p.name}
            <small>
              Schmerz {p.pain}/10 am {shortDate(p.date)}. Wie heute?
            </small>
          </span>
          <div className="seg" role="group" aria-label={p.name}>
            {([['omit', 'weglassen'], ['shallow', 'weniger tief'], ['same', 'gleich lassen']] as const).map(([k, l]) => (
              <button key={k} className={choices[p.index] === k ? 'on' : ''} aria-pressed={choices[p.index] === k} onClick={() => setChoices({ ...choices, [p.index]: k })}>
                {l}
              </button>
            ))}
          </div>
        </div>
      ))}
      {advice && (
        <div className={`advice ${advice.action === 'skip' ? 'stop' : ''}`}>
          <b>{advice.text}</b>
          <span>{advice.why}</span>
          <button className="btn small primary" disabled={busy || missing} onClick={() => (setBusy(true), void onAccept(advice, choices))}>
            {stop ? 'Übernehmen' : 'Übernehmen und starten'}
          </button>
        </div>
      )}
      <button className={`btn ${missing || advice ? '' : 'primary'}`} onClick={() => onStart(choices)}>
        {missing ? 'Ohne Angabe starten' : advice ? 'Wie geplant starten' : 'Starten'}
      </button>
    </Sheet>
  )
}
