/** Notiz am Ende eines Trainings. Sie bleibt in der App, ausser Fabian schickt sie ausdrücklich zu Strava mit. */
export function NoteField({ value, onChange, placeholder, share, onShare }: { value: string; onChange: (v: string) => void; placeholder?: string; share: boolean; onShare: (v: boolean) => void }) {
  return (
    <>
      <label>
        Deine Notiz fürs nächste Mal (optional)
        <textarea rows={2} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      </label>
      {value.trim() ? <ShareNote on={share} onChange={onShare} /> : null}
    </>
  )
}

export function ShareNote({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>
        Notiz auch auf Strava zeigen
        <span className="sub muted">{on ? 'geht beim Hochladen mit' : 'bleibt privat in der App'}</span>
      </span>
    </label>
  )
}
