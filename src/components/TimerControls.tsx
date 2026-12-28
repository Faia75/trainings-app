import { useState } from 'react'

export interface TimerAction {
  label: string
  aria?: string
  onClick: () => void
  disabled?: boolean
}

/** Tasten aller Vollbild-Timer: eine grosse, daneben Überspringen, Seltenes unter «Mehr». main ersetzt die Pause-Taste. */
export function TimerControls({ paused, main, onPause, onResume, onSkip, more }: { paused: boolean; main?: TimerAction; onPause: () => void; onResume: () => void; onSkip: () => void; more: TimerAction[] }) {
  const [open, setOpen] = useState(false)
  const big = main ?? (paused ? { label: 'Fortsetzen', onClick: onResume } : { label: 'Pause', onClick: onPause })
  return (
    <div className="timer-ctrl">
      {open && (
        <div className="timer-more">
          {more.map((a) => (
            <button key={a.label} aria-label={a.aria} disabled={a.disabled} onClick={() => (setOpen(false), a.onClick())}>
              {a.label}
            </button>
          ))}
        </div>
      )}
      <button className={`big ${main || paused ? 'go' : ''}`} onClick={() => (setOpen(false), big.onClick())}>
        {big.label}
      </button>
      <button onClick={() => (setOpen(false), onSkip())}>Überspringen</button>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        Mehr
      </button>
    </div>
  )
}
