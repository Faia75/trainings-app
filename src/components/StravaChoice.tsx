import { useStore } from '../lib/store'
import { stravaDefault } from '../lib/strava'
import type { Session } from '../lib/types'

/** Schalter "Zu Strava hochladen" für eine Einheit. Standard aus den Einstellungen, hier übersteuerbar. */
export function StravaChoice({ s, onChange }: { s: Session; onChange: (v: boolean | undefined) => void }) {
  const { config } = useStore()
  if (s.source === 'strava') return null
  const def = stravaDefault(s, config)
  const on = s.strava ?? def
  return (
    <label className="check strava-choice">
      <input
        type="checkbox"
        checked={on}
        // Gleich wie der Standard: Feld weglassen, damit spätere Änderungen in den Einstellungen gelten
        onChange={(e) => onChange(e.target.checked === def ? undefined : e.target.checked)}
      />
      <span>
        Zu Strava hochladen
        <span className="sub muted">{s.strava === undefined ? ' · Standard der Kategorie' : ' · nur für diese Einheit geändert'}</span>
      </span>
    </label>
  )
}
