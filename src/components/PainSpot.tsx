import { useState } from 'react'
import { FINGERS, JOINTS, KNEE_AT, KNEE_SIDES, fingerText, kneeText, type Finger, type FingerSpot, type KneeSpot } from '../lib/pain'

/** Finger der linken Hand von vorn (Handfläche), Lage in der Zeichnung. Rechts wird gespiegelt. */
const LAYOUT: Record<Finger, { x: number; top: number; step: number }> = {
  little: { x: 34, top: 74, step: 40 },
  ring: { x: 90, top: 34, step: 46 },
  middle: { x: 146, top: 18, step: 48 },
  index: { x: 202, top: 34, step: 46 },
  thumb: { x: 266, top: 150, step: 46 },
}
const W = 300

/** Antippbare Hand: Finger und Gelenk mit einem Tipp. */
export function HandMap({ value, onChange }: { value?: FingerSpot; onChange: (s: FingerSpot) => void }) {
  const [hand, setHand] = useState<'L' | 'R'>(value?.hand ?? 'R')
  const pickHand = (h: 'L' | 'R') => {
    setHand(h)
    if (value) onChange({ ...value, hand: h })
  }
  return (
    <div className="hand-map">
      <div className="seg" role="group" aria-label="Welche Hand?">
        {(['L', 'R'] as const).map((h) => (
          <button key={h} type="button" className={hand === h ? 'on' : ''} aria-pressed={hand === h} onClick={() => pickHand(h)}>
            {h === 'L' ? 'linke Hand' : 'rechte Hand'}
          </button>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} 300`} role="group" aria-label="Wo am Finger? Blick auf die Handfläche">
        <rect className="palm" x="10" y="190" width="218" height="106" rx="30" />
        {FINGERS.map(([f, label]) => {
          const l = LAYOUT[f]
          const x = hand === 'L' ? l.x : W - l.x
          const joints = f === 'thumb' ? JOINTS.filter(([j]) => j === 'tip' || j === 'base') : JOINTS
          return (
            <g key={f}>
              <rect className="digit" x={x - 21} y={l.top - 16} width="42" height={l.step * (joints.length - 1) + (f === 'thumb' ? 60 : 44)} rx="21" />
              {joints.map(([j, jl], i) => {
                const on = value?.finger === f && value.joint === j && value.hand === hand
                const pick = () => onChange({ hand, finger: f, joint: j })
                return (
                  <g key={j} role="button" tabIndex={0} aria-pressed={on} aria-label={`${label}, ${jl}`} className={on ? 'spot on' : 'spot'} onClick={pick} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick())}>
                    <rect x={x - 27} y={l.top + i * l.step - 22} width="54" height={l.step} fill="transparent" />
                    <circle cx={x} cy={l.top + i * l.step} r={on ? 16 : 9} />
                  </g>
                )
              })}
            </g>
          )
        })}
      </svg>
      <p className="hint">Blick auf die Handfläche. Von oben: Endgelenk, Mittelgelenk, Grundglied mit Ringband A2, Grundgelenk.</p>
    </div>
  )
}

export function FingerWhere({ value, suggested, onChange }: { value?: FingerSpot; suggested?: FingerSpot; onChange: (s: FingerSpot) => void }) {
  const [open, setOpen] = useState(!value && !suggested)
  if (!open)
    return (
      <div className="spot-line">
        <span>{fingerText((value ?? suggested)!)}</span>
        {!value && (
          <button type="button" className="btn small" onClick={() => onChange(suggested!)}>
            Wieder dort
          </button>
        )}
        <button type="button" className="btn small" onClick={() => setOpen(true)}>
          {value ? 'ändern' : 'Woanders'}
        </button>
      </div>
    )
  return <HandMap value={value} onChange={onChange} />
}

export function KneeWhere({ value, suggested, onChange }: { value?: KneeSpot; suggested?: KneeSpot; onChange: (s: KneeSpot) => void }) {
  const [open, setOpen] = useState(!value && !suggested)
  if (!open)
    return (
      <div className="spot-line">
        <span>Knie {kneeText((value ?? suggested)!)}</span>
        {!value && (
          <button type="button" className="btn small" onClick={() => onChange(suggested!)}>
            Wieder dort
          </button>
        )}
        <button type="button" className="btn small" onClick={() => setOpen(true)}>
          {value ? 'ändern' : 'Woanders'}
        </button>
      </div>
    )
  return (
    <div className="knee-where">
      <div className="seg" role="group" aria-label="Welches Knie?">
        {KNEE_SIDES.map(([k, l]) => (
          <button key={k} type="button" className={value?.side === k ? 'on' : ''} aria-pressed={value?.side === k} onClick={() => onChange({ ...value, side: k })}>
            {l}
          </button>
        ))}
      </div>
      {value && (
        <div className="seg" role="group" aria-label="Wo am Knie?">
          {KNEE_AT.map(([k, l]) => (
            <button key={k} type="button" className={value.at === k ? 'on' : ''} aria-pressed={value.at === k} onClick={() => onChange({ ...value, at: k })}>
              {l}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
