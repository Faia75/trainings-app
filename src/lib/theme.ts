// Darstellung: dunkel, hell mit hohem Kontrast für draussen, oder wie das Gerät.
import { safeSet } from './idb'

export type Theme = 'auto' | 'light' | 'dark'
const KEY = 'ta-theme'
export const THEMES: [Theme, string][] = [['auto', 'Wie das Gerät'], ['light', 'Hell'], ['dark', 'Dunkel']]
export const themePref = (): Theme => {
  const v = localStorage.getItem(KEY)
  return v === 'light' || v === 'dark' || v === 'auto' ? v : 'dark'
}
const system = matchMedia('(prefers-color-scheme: light)')
export function applyTheme() {
  const pref = themePref()
  const light = pref === 'light' || (pref === 'auto' && system.matches)
  document.documentElement.dataset.theme = light ? 'light' : 'dark'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#f2f4f7' : '#0f1115')
}
export const setTheme = (t: Theme) => (safeSet(KEY, t), applyTheme())
system.addEventListener('change', applyTheme)

/** Farbe für Linien, Balken und Schrift: im hellen Modus dunkler, sonst verschwinden Gelb und Hellgrün auf Weiss. */
export const ink = (color: string) => `color-mix(in oklab, ${color} var(--ink), #000)`
