// Welche App-Einheiten lädt das Daten-Repo (scripts/strava-push.mjs) zu Strava hoch?
// Gleiche Regeln wie im Skript: Kategorie-Schalter in den Einstellungen, pro Einheit übersteuerbar.
import type { AppConfig, Session, SessionType } from './types'

/** Standard je Kategorie: Ausdauer kommt schon von Garmin, Physio bleibt nur in der App. */
export const STRAVA_DEFAULT_OFF: SessionType[] = ['ride', 'run', 'xcski', 'skitour', 'piste', 'hike', 'other', 'physio']

export const stravaTypeOn = (t: SessionType, cfg: AppConfig) => cfg.strava?.types?.[t] ?? !STRAVA_DEFAULT_OFF.includes(t)

/** Reine Blackroll-Einheit (Titel/Id nennt Blackroll und alle Übungen sind Rollen). */
export const isBlackrollOnly = (s: Session) =>
  /blackroll|faszienroll|foam/i.test(`${s.id} ${s.title}`) && !(s.exercises ?? []).some((e) => !/blackroll|roll/i.test(e.name))

/** Standard für diese Einheit, ohne eigene Übersteuerung. */
export function stravaDefault(s: Session, cfg: AppConfig): boolean {
  if (!stravaTypeOn(s.type, cfg)) return false
  if (((cfg.strava?.skipBlackroll ?? true) && isBlackrollOnly(s)) || s.habit) return false
  return true
}

/** Wird die Einheit (sobald erledigt) hochgeladen? Einträge von Strava selbst nie. */
export const uploadsToStrava = (s: Session, cfg: AppConfig) => s.source !== 'strava' && (s.strava ?? stravaDefault(s, cfg))
