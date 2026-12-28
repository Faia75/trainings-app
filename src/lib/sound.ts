// Töne und Stimme der Timer. Die Wahl gilt pro Gerät (iPhone in der Halle, iPad zu Hause).
import { safeSet } from './idb'

export type SoundMode = 'off' | 'tone' | 'voice'
export interface SoundSettings {
  mode: SoundMode
  volume: number // 0–1
  loud: boolean // auch bei Stummschaltung; hält dafür Musik anderer Apps an
}
const KEY = 'ta-sound'
const DEFAULT: SoundSettings = { mode: 'tone', volume: 0.5, loud: false }

export function soundSettings(): SoundSettings {
  try {
    return { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundSettings>) }
  } catch {
    return DEFAULT
  }
}
export function setSound(s: SoundSettings) {
  safeSet(KEY, JSON.stringify(s))
  applySession(s)
}

/** iOS ab 17: «playback» übergeht den Stummschalter, gilt aber als alleinige Wiedergabe und pausiert Musik. */
function applySession(s: SoundSettings) {
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) session.type = s.mode !== 'off' && s.loud ? 'playback' : 'auto'
}

let ctx: AudioContext | null = null
/** Kurzer Piepton. gain: leiser für Erinnerungen (Anteil der eingestellten Lautstärke). */
export function beep(freq = 880, ms = 120, gain = 1) {
  const s = soundSettings()
  if (s.mode === 'off' || !s.volume) return
  try {
    if (!ctx) {
      applySession(s)
      ctx = new AudioContext()
    }
    if (ctx.state !== 'running') void ctx.resume()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = freq
    g.gain.value = 0.3 * s.volume * gain
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + ms / 1000)
  } catch {
    /* ohne Ton weiter */
  }
}

/** Ansage, nur wenn die Stimme gewählt ist. Eine neue Ansage ersetzt die laufende. */
export function say(text: string) {
  const s = soundSettings()
  if (s.mode !== 'voice' || !('speechSynthesis' in window)) return
  try {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'de-DE'
    u.volume = s.volume
    speechSynthesis.speak(u)
  } catch {
    /* ohne Stimme weiter */
  }
}

/** Beim Tippen auf Start aufrufen: iOS gibt Ton und Stimme erst nach einer Berührung frei. */
export function unlockSound() {
  beep(660, 1, 0.01)
  say(' ')
}
