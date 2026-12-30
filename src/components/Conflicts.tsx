import { conflictLabel, conflictValue } from '../lib/conflicts'
import { useStore } from '../lib/store'

/** Dieselbe Angabe wurde auf zwei Geräten verschieden geändert: hier wird entschieden, was gilt. */
export function Conflicts() {
  const { conflicts, resolveConflict } = useStore()
  if (!conflicts.length) return null
  return (
    <section className="conflicts" aria-label="Auf zwei Geräten geändert">
      {conflicts.map((c) => (
        <div key={c.key} className="card">
          <b>{c.title}</b>
          <span className="sub">{conflictLabel(c.path)} wurde auf zwei Geräten verschieden geändert. Was gilt?</span>
          <div className="actions">
            <button className="btn small primary" onClick={() => void resolveConflict(c, false)}>
              Dieses Gerät: {conflictValue(c.path, c.mine)}
            </button>
            <button className="btn small" onClick={() => void resolveConflict(c, true)}>
              Anderes Gerät: {conflictValue(c.path, c.other)}
            </button>
          </div>
        </div>
      ))}
    </section>
  )
}
