import { startOptions } from '../lib/descent'
import type { Pain, SessionType } from '../lib/types'

export function StartOfPain({ type, value, onChange }: { type: SessionType; value?: Pain['start']; onChange: (v: Pain['start']) => void }) {
  return (
    <div className="choice">
      <div className="trk-label">Wann begann es?</div>
      <div className="seg" role="group" aria-label="Wann begann der Schmerz?">
        {startOptions(type).map(([k, l]) => (
          <button key={k} type="button" className={value === k ? 'on' : ''} aria-pressed={value === k} onClick={() => onChange(value === k ? undefined : k)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}
