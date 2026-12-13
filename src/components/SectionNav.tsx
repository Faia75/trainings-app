import { ENDURANCE_TYPES, typeInfo } from '../lib/categories'
import { go } from '../lib/router'
import type { ClimbType, EnduranceType, HealthType, Section } from '../lib/types'

export type SectionFilter = 'all' | Section
const KEY = 'ta-cal-filter'
export const loadSection = (): SectionFilter => (localStorage.getItem(KEY) as SectionFilter) || 'all'

export const CLIMB_TABS: { key: string; label: string; type?: ClimbType }[] = [
  { key: 'uebersicht', label: 'Übersicht' },
  { key: 'finger', label: 'Finger', type: 'finger' },
  { key: 'board', label: 'Board', type: 'board' },
  { key: 'bouldern', label: 'Bouldern', type: 'boulder' },
  { key: 'seil', label: 'Seil', type: 'rope' },
  { key: 'technik', label: 'Technik', type: 'technique' },
]

export const HEALTH_TABS: { key: string; label: string; type?: HealthType }[] = [
  { key: 'uebersicht', label: 'Übersicht' },
  { key: 'mobilitaet', label: 'Mobilität', type: 'mobility' },
  { key: 'dehnen', label: 'Dehnen', type: 'stretch' },
  { key: 'praevention', label: 'Prävention', type: 'prevention' },
  { key: 'physio', label: 'Physio', type: 'physio' },
  { key: 'knie', label: 'Knie-Rehab', type: 'rehab' },
]

/**
 * Kopf für Kalender und Auswertungen: Alle / Klettern / Ausdauer, darunter die Unteransichten
 * (erste ist immer der Kalender). tab = 'kalender' oder der Schlüssel der Auswertung.
 */
export function SectionNav({
  section,
  tab,
  onSection,
  sports,
}: {
  section: SectionFilter
  tab: string
  onSection?: (s: SectionFilter) => void
  sports?: EnduranceType[]
}) {
  const choose = (s: SectionFilter) => {
    localStorage.setItem(KEY, s)
    if (tab === 'kalender' || s === 'all') {
      if (tab === 'kalender' && onSection) onSection(s)
      else go('kalender')
    } else go(s === 'climbing' ? 'klettern/uebersicht' : s === 'health' ? 'mobilitaet/uebersicht' : 'ausdauer/alle')
  }
  const sub =
    section === 'climbing'
      ? CLIMB_TABS.map((t) => ({ key: t.key, label: t.label, path: `klettern/${t.key}` }))
      : section === 'endurance'
        ? [
            { key: 'alle', label: 'Übersicht', path: 'ausdauer/alle' },
            ...(sports ?? ENDURANCE_TYPES).map((t) => ({ key: t, label: `${typeInfo(t).icon} ${typeInfo(t).label}`, path: `ausdauer/${t}` })),
          ]
        : section === 'health'
          ? HEALTH_TABS.map((t) => ({ key: t.key, label: t.label, path: `mobilitaet/${t.key}` }))
          : []
  return (
    <>
      <div className="seg">
        {(['all', 'climbing', 'endurance', 'health'] as SectionFilter[]).map((f) => (
          <button key={f} className={section === f ? 'on' : ''} onClick={() => choose(f)}>
            {f === 'all' ? 'Alle' : f === 'climbing' ? 'Klettern' : f === 'endurance' ? 'Ausdauer' : 'Mobilität'}
          </button>
        ))}
      </div>
      {sub.length > 0 && (
        <div className="tabs scroll sub-tabs">
          <button className={tab === 'kalender' ? 'on' : ''} onClick={() => go('kalender')}>
            📅 Kalender
          </button>
          {sub.map((t) => (
            <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => go(t.path)}>
              {t.label}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
