import { useEffect } from 'react'
import { SERVICES, runTime, statusLine } from '../lib/external'
import { useStore } from '../lib/store'

/** Strava, Google-Kalender und Garmin jetzt abgleichen. full = mit dem Stand jedes Dienstes. */
export function ExternalSync({ full }: { full?: boolean }) {
  const { backend, online, external } = useStore()
  const { status, busy, msg, load, start } = external
  useEffect(() => void load(), [load])
  if (!backend.dispatch) return null
  const line = statusLine(status)
  return (
    <div className="card sync-status">
      <b>Externe Daten</b>
      {full && status ? (
        <ul>
          {SERVICES.filter(([k]) => status[k]).map(([k, label]) => (
            <li key={k} className={status[k].ok ? '' : 'bad'}>
              <span>
                {status[k].ok ? '✓' : '⚠'} {label}
              </span>
              <span>{runTime(status[k].okAt)}</span>
              {!status[k].ok && (
                <small>
                  Letzter Versuch {runTime(status[k].at)}: {status[k].error}
                </small>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="sub">Strava, Google-Kalender und Garmin</p>
          <p className={line.bad ? 'sub bad' : 'sub'}>{line.text}</p>
        </>
      )}
      <button className="btn" disabled={busy || !online} onClick={() => void start()}>
        {busy ? 'Synchronisiert …' : 'Jetzt synchronisieren'}
      </button>
      {(msg || !online) && (
        <p className="hint" role="status">
          {online || busy ? msg : 'Ohne Netz geht das nicht.'}
        </p>
      )}
    </div>
  )
}
