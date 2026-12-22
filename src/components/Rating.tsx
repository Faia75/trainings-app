const QUALITY = ['Abgebrochen / sehr unsauber', 'Unsauber', 'Okay', 'Sauber', 'Perfekt']

/** Ausführung (1–5 Sterne) und Anstrengung nach einem Fingertraining. */
export function Rating({ quality, setQuality, rpe, setRpe }: { quality: number; setQuality: (n: number) => void; rpe: number; setRpe: (n: number) => void }) {
  return (
    <>
      <div className="trk-label">Wie sauber war die Ausführung?</div>
      <div className="quality">
        {QUALITY.map((q, i) => (
          <button key={q} className={quality === i + 1 ? 'on' : ''} onClick={() => setQuality(i + 1)}>
            <b>{'★'.repeat(i + 1)}</b>
            <span>{q}</span>
          </button>
        ))}
      </div>
      <div className="trk-label">Wie hart war's? (RPE)</div>
      <div className="trk-rpe" role="group" aria-label="Anstrengung">
        {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <button key={n} className={rpe === n ? 'on' : ''} onClick={() => setRpe(n)}>
            {n}
          </button>
        ))}
      </div>
    </>
  )
}
