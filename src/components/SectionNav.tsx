import { safeSet } from '../lib/idb'
import { ENDURANCE_TYPES, typeInfo } from '../lib/categories'
import { go } from '../lib/router'
import type { ClimbType, EnduranceType, HealthType, Section } from '../lib/types'

export type SectionFilter = 'all' | Section
const KEY = 'ta-cal-filter'
export const saveSection = (s: SectionFilter) => safeSet(KEY, s)
export const loadSection = (): SectionFilter => (localStorage.getItem(KEY) as SectionFilter) || 'all'

export const CLIMB_TABS: { key: string; label: string; type?: ClimbType }[] = [
  { key: 'uebersicht', label: 'Übersicht' },
  { key: 'finger', label: 'Finger', type: 'finger' },
  { key: 'board', label: 'Board', type: 'board' },
  { key: 'bouldern', label: 'Bouldern', type: 'boulder' },
  { key: 'seil', label: 'Seil', type: 'rope' },
  { key: 'technik', label: 'Technik', type: 'technique' },
  { key: 'kraft', label: 'Kraft', type: 'strength' },
]

export const HEALTH_TABS: { key: string; label: string; type?: HealthType }[] = [
  { key: 'uebersicht', label: 'Übersicht' },
  { key: 'reha', label: 'Verletzungen & Reha', type: 'rehab' },
  { key: 'mobilitaet', label: 'Mobilität', type: 'mobility' },
  { key: 'dehnen', label: 'Dehnen', type: 'stretch' },
  { key: 'praevention', label: 'Prävention', type: 'prevention' },
  { key: 'physio', label: 'Physio', type: 'physio' },
]

/** Unteransichten von "Alle", Schlüssel = Route. */
const ALL_TABS = [
  { key: 'auswertung', label: 'Übersicht' },
  { key: 'schlaf', label: 'Schlaf & HRV' },
  { key: 'physio', label: 'Physio & Reha' },
]

/** Kopf der Auswertungen: Alle / Klettern / Ausdauer / Mobilität, darunter die Unteransichten. */
export function SectionNav({ section, tab, sports }: { section: SectionFilter; tab: string; sports?: EnduranceType[] }) {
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
          : ALL_TABS.map((t) => ({ ...t, path: t.key }))
  return (
    <>
      <div className="seg">
        {SECTIONS.map((f) => (
          <button key={f.key} className={section === f.key ? 'on' : ''} onClick={() => go(f.path)}>
            {f.label}
          </button>
        ))}
      </div>
      {sub.length > 0 && (
        <div className="tabs scroll sub-tabs">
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

export const SECTIONS: { key: SectionFilter; label: string; path: string }[] = [
  { key: 'all', label: 'Alle', path: 'auswertung' },
  { key: 'climbing', label: 'Klettern', path: 'klettern/uebersicht' },
  { key: 'endurance', label: 'Ausdauer', path: 'ausdauer/alle' },
  { key: 'health', label: 'Mobilität', path: 'mobilitaet/uebersicht' },
]
