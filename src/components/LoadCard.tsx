import type { Load } from '../lib/stats'

/** Letzte 7 Tage gegen den eigenen Schnitt. Farbe erst, wenn genug bekannt ist; keine Aussage über Verletzungen. */
export function LoadCard({ title, v, hint }: { title: string; v: Load; hint?: string }) {
  const r = v.ratio
  const diff = r === null ? 0 : Math.round((r - 1) * 100)
  const state = r === null || !v.ready ? 'none' : r > 1.5 ? 'high' : r > 1.3 ? 'warn' : r < 0.8 ? 'low' : 'ok'
  const text = r === null ? 'Noch keine Daten' : Math.abs(diff) <= 5 ? 'wie dein Schnitt' : diff > 0 ? 'mehr als dein Schnitt' : 'weniger als dein Schnitt'
  const missing = [v.days < 28 && `erst ${v.days} von 28 Tagen erfasst`, v.known < 0.7 && `Anstrengung bei ${Math.round(v.known * 100)} % der Last bekannt, Rest geschätzt`].filter(Boolean)
  return (
    <div className={`card load ${state}`}>
      <span className="label">{title}</span>
      <span className="value">{r === null ? '–' : `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff)} %`}</span>
      <span className="sub">{text}, letzte 7 Tage gegen 4 Wochen</span>
      {hint && <span className="sub">{hint}</span>}
      {r !== null && missing.length > 0 && <span className="sub load-miss">Noch wenig aussagekräftig: {missing.join('; ')}.</span>}
    </div>
  )
}
