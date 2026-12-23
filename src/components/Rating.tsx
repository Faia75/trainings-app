const QUALITY = ['Abgebrochen / sehr unsauber', 'Unsauber', 'Okay', 'Sauber', 'Perfekt']

/** Nur speichern, was wirklich angegeben wurde. */
export const ratingOf = (quality?: number, rpe?: number) => ({ ...(quality ? { quality } : {}), ...(rpe ? { rpe } : {}) })

/** Anstrengung 1–10. Startet leer: ohne Angabe schätzt die App nach Kategorie. Nochmals tippen löscht die Angabe. */
export function RpeInput({ value, onChange, from = 2 }: { value?: number; onChange: (n: number | undefined) => void; from?: number }) {
  return (
    <>
      <div className="trk-label">Wie hart war's? (RPE)</div>
      <div className="trk-rpe" role="group" aria-label="Anstrengung">
        {Array.from({ length: 11 - from }, (_, i) => from + i).map((n) => (
          <button key={n} type="button" aria-pressed={value === n} className={value === n ? 'on' : ''} onClick={() => onChange(value === n ? undefined : n)}>
            {n}
          </button>
        ))}
      </div>
      {!value && <p className="hint">Noch keine Angabe. Ohne sie schätzt die App die Anstrengung.</p>}
    </>
  )
}

/** Ausführung (1–5 Sterne) und Anstrengung nach einem Fingertraining. */
export function Rating({ quality, setQuality, rpe, setRpe }: { quality?: number; setQuality: (n: number | undefined) => void; rpe?: number; setRpe: (n: number | undefined) => void }) {
  return (
    <>
      <div className="trk-label">Wie sauber war die Ausführung?</div>
      <div className="quality">
        {QUALITY.map((q, i) => (
          <button key={q} aria-pressed={quality === i + 1} className={quality === i + 1 ? 'on' : ''} onClick={() => setQuality(quality === i + 1 ? undefined : i + 1)}>
            <b>{'★'.repeat(i + 1)}</b>
            <span>{q}</span>
          </button>
        ))}
      </div>
      {!quality && <p className="hint">Ohne Bewertung schlägt die App keine höhere Last vor.</p>}
      <RpeInput value={rpe} onChange={setRpe} />
    </>
  )
}
