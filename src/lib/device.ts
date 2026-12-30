// Zustand dieses Geräts: dauerhafter Speicher, wartende Änderungen, Ablauf des Tokens.
import { loadGithubSettings } from './backend'
import { addDays, fromISO, today } from './dates'

/** Bittet das System, die Daten dieser App nicht von sich aus zu löschen. */
export const askPersist = () => void navigator.storage?.persist?.().catch(() => false)
export const isPersisted = async (): Promise<boolean | undefined> => navigator.storage?.persisted?.().catch(() => undefined)

const SINCE_KEY = 'ta-pending-since'
export function notePending(open: boolean) {
  try {
    if (!open) localStorage.removeItem(SINCE_KEY)
    else if (!localStorage.getItem(SINCE_KEY)) localStorage.setItem(SINCE_KEY, String(Date.now()))
  } catch {
    /* ohne Speicher kein Hinweis */
  }
}
const LATE_MS = 24 * 3600e3
/** Liegt eine Änderung länger als einen Tag nur auf diesem Gerät? */
export function pendingLate(now = Date.now()): boolean {
  const v = Number(localStorage.getItem(SINCE_KEY))
  return !!v && now - v > LATE_MS
}

export const TOKEN_DAYS = 90
const TOKEN_WARN = 14
/** Tage bis zum Ablauf des Tokens, sobald es knapp wird. */
export function tokenDaysLeft(): number | undefined {
  const until = loadGithubSettings()?.expires
  if (!until) return undefined
  const n = Math.round((fromISO(until).getTime() - fromISO(today()).getTime()) / 86400e3)
  return n <= TOKEN_WARN ? n : undefined
}

const LATER_KEY = 'ta-backup-later'
export const snoozeBackup = () => localStorage.setItem(LATER_KEY, addDays(today(), 7))
export const backupSnoozed = () => (localStorage.getItem(LATER_KEY) ?? '') > today()
