import { useState } from 'react'
import { Hint } from './Hint'
import { PainScale } from './PainInput'
import type { BodyPart } from '../lib/types'

/** Schmerz im Tages-Check mit einem Tipp: 0, wie gestern oder anders. Nichts ist vorgewählt. */
export function QuickPain({ part, label, hint, value, yesterday, onChange }: { part?: BodyPart; label: string; hint?: string; value?: number; yesterday?: number; onChange: (v: number | undefined) => void }) {
  const [open, setOpen] = useState(false)
  if (open || (value !== undefined && value !== 0 && value !== yesterday)) return <PainScale part={part} label={label} hint={hint} value={value} onChange={onChange} />
  return (
    <div className="quick-pain">
      <span>
        {label}
      </span>
      {hint && <Hint id="knie" text={hint} />}
      <div className="seg" role="group" aria-label={label}>
        <button type="button" className={value === 0 ? 'on' : ''} aria-pressed={value === 0} aria-label="0, keine Schmerzen" onClick={() => onChange(value === 0 ? undefined : 0)}>
          0
        </button>
        {!!yesterday && (
          <button type="button" className={value === yesterday ? 'on' : ''} aria-pressed={value === yesterday} onClick={() => onChange(value === yesterday ? undefined : yesterday)}>
            wie gestern: {yesterday}
          </button>
        )}
        <button type="button" onClick={() => setOpen(true)}>
          anders
        </button>
      </div>
    </div>
  )
}
