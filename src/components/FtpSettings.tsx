import { useState } from 'react'
import { shortDate, today } from '../lib/dates'
import { ftpOn } from '../lib/power'
import { useStore } from '../lib/store'

const okW = (n: number) => n >= 80 && n <= 600

/** FTP mit Datum und Verlauf. Grundlage für Wattvorgaben in %, geht beim Abgleich zu intervals.icu. */
export function FtpSettings() {
  const { config, saveConfig } = useStore()
  const list = [...(config.ftp ?? [])].sort((a, b) => b.date.localeCompare(a.date))
  const cur = ftpOn(list, today())
  const [date, setDate] = useState(today())
  const [watts, setWatts] = useState('')
  const [best, setBest] = useState('')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const w = Math.round(Number(watts))
  const fromTest = Math.round(Number(best) * 0.75)
  const store = async (next: typeof list, text: string) => {
    await saveConfig({ ...config, ftp: next.length ? [...next].sort((a, b) => a.date.localeCompare(b.date)) : undefined })
    setMsg(text)
  }
  return (
    <section>
      <p>{cur ? <>Aktuell gilt <b>{cur} W</b>{config.bodyKg ? ` (${(cur / config.bodyKg).toFixed(1).replace('.', ',')} W/kg)` : ''}.</> : 'Noch keine FTP eingetragen. Bis dahin gilt bei Radeinheiten die Pulszone.'}</p>
      <p className="muted">
        Aus der FTP rechnet die App die Prozente geplanter Radeinheiten in Watt um. Beim Abgleich geht sie auch zu intervals.icu. Ändere sie darum nur hier.
      </p>
      <div className="card ftp-new">
        <b>Neuer Wert</b>
        <div className="grid3">
          <label>
            Datum
            <input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            FTP in Watt
            <input type="number" inputMode="numeric" value={watts} onChange={(e) => setWatts(e.target.value)} />
          </label>
          <label>
            Notiz
            <input value={note} placeholder="z. B. Rampentest" onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
        <label>
          Aus dem Rampentest: Watt der besten Minute
          <span className="row">
            <input type="number" inputMode="numeric" value={best} onChange={(e) => setBest(e.target.value)} />
            <button className="btn small" disabled={!okW(fromTest)} onClick={() => (setWatts(String(fromTest)), setNote('Rampentest'))}>
              75 % übernehmen
            </button>
          </span>
        </label>
        <button
          className="btn small primary"
          disabled={!okW(w) || !date || date > today()}
          onClick={() =>
            void store([...list.filter((x) => x.date !== date), { date, watts: w, ...(note.trim() ? { note: note.trim() } : {}) }], 'Gespeichert.').then(() => {
              setWatts('')
              setBest('')
              setNote('')
            })
          }
        >
          Speichern
        </button>
      </div>
      {msg && <p className="hint">{msg}</p>}
      {list.length > 0 && (
        <table className="results">
          <thead>
            <tr>
              <th>Datum</th>
              <th>FTP</th>
              <th>Notiz</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.date}>
                <td>{shortDate(x.date)}{x.date.slice(0, 4)}</td>
                <td>{x.watts} W</td>
                <td>{x.note}</td>
                <td>
                  <button className="icon" aria-label={`FTP vom ${shortDate(x.date)} löschen`} onClick={() => void store(list.filter((y) => y !== x), 'Gelöscht.')}>
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
