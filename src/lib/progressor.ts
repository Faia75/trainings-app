import { useCallback, useEffect, useRef, useState } from 'react'
import { Progressor } from '@hangtime/grip-connect'

// Verbindung zum Tindeq Progressor über Web Bluetooth (Chrome/Edge, auf iOS: Bluefy-Browser).

export type DeviceStatus = 'idle' | 'lost' | 'connecting' | 'connected' | 'error'
export interface Sample {
  t: number // ms (performance.now)
  kg: number
}

export const bluetoothAvailable = () => typeof navigator !== 'undefined' && 'bluetooth' in navigator

/** So lange ohne Messwert gilt die Verbindung als verloren (der Progressor sendet auch unbelastet ständig). */
const LOST_MS = 2000

export function useProgressor() {
  const dev = useRef<Progressor | null>(null)
  const [status, setStatus] = useState<DeviceStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [battery, setBattery] = useState<string | null>(null)
  const listeners = useRef(new Set<(s: Sample) => void>())
  const last = useRef<Sample>({ t: 0, kg: 0 })
  const demo = useRef<ReturnType<typeof setInterval> | null>(null)

  const connect = useCallback(async () => {
    setError(null)
    // Nach einem Abriss: alte Verbindung aufräumen, bevor neu gekoppelt wird
    if (demo.current) clearInterval(demo.current)
    demo.current = null
    try {
      dev.current?.disconnect()
    } catch {
      /* war schon getrennt */
    }
    dev.current = null
    // Demo ohne Gerät (zum Testen der Ansicht): localStorage ta-demo-force = "1"
    if (localStorage.getItem('ta-demo-force') === '1') {
      const t0 = performance.now()
      demo.current = setInterval(() => {
        if (localStorage.getItem('ta-demo-force') !== '1') return // Demo: Abriss der Verbindung nachstellen
        const t = performance.now()
        const c = ((t - t0) / 1000) % 10
        const kg = c < 7 ? Math.min(1, c * 2) * (26 + 2 * Math.sin(c * 3)) + Math.random() : Math.random() * 0.4
        const s = { t, kg }
        last.current = s
        listeners.current.forEach((fn) => fn(s))
      }, 25)
      setBattery('Demo')
      setStatus('connected')
      return
    }
    if (!bluetoothAvailable()) {
      setError('Dieser Browser kann kein Bluetooth. Auf iPhone/iPad die App in Bluefy öffnen.')
      setStatus('error')
      return
    }
    setStatus('connecting')
    const d = new Progressor()
    dev.current = d
    await d.connect(
      async () => {
        try {
          // Akku zuerst lesen (geht nur, solange nicht gestreamt wird)
          const b = await d.battery().catch(() => undefined)
          if (b) setBattery(`${(Number(b) / 1000).toFixed(2)} V`)
          d.notify((m) => {
            const s = { t: performance.now(), kg: Math.max(0, m.current) }
            last.current = s
            listeners.current.forEach((fn) => fn(s))
          }, 'kg')
          await d.stream()
          setStatus('connected')
        } catch (e) {
          setError(String((e as Error).message ?? e))
          setStatus('error')
        }
      },
      (e) => {
        setError(e.message)
        setStatus('error')
      },
    )
  }, [])

  const disconnect = useCallback(async () => {
    if (demo.current) {
      clearInterval(demo.current)
      demo.current = null
      setStatus('idle')
    }
    const d = dev.current
    if (!d) return
    try {
      await d.stop()
    } catch {
      /* ignore */
    }
    d.disconnect()
    dev.current = null
    setStatus('idle')
  }, [])

  // Kommen keine Messwerte mehr, ist die Verbindung weg, auch wenn der Browser nichts meldet.
  // Im Hintergrund stehen Timer und Messwerte still: nach dem Zurückkehren zählt die Zeit neu.
  useEffect(() => {
    if (status !== 'connected' && status !== 'lost') return
    let since = performance.now()
    const back = () => {
      since = performance.now()
    }
    document.addEventListener('visibilitychange', back)
    const t = setInterval(() => {
      const now = performance.now()
      if (now - last.current.t < LOST_MS) return setStatus('connected') // Messwerte kommen (wieder)
      if (document.visibilityState !== 'visible' || now - since < LOST_MS) return
      last.current = { ...last.current, kg: 0 }
      setStatus('lost')
    }, 500)
    return () => {
      document.removeEventListener('visibilitychange', back)
      clearInterval(t)
    }
  }, [status])

  /** Nullpunkt setzen (Gerät muss streamen und unbelastet hängen). */
  const tare = useCallback(() => {
    dev.current?.tare()
  }, [])

  const subscribe = useCallback((fn: (s: Sample) => void) => {
    listeners.current.add(fn)
    return () => {
      listeners.current.delete(fn)
    }
  }, [])

  useEffect(
    () => () => {
      if (demo.current) clearInterval(demo.current)
      const d = dev.current
      if (d) {
        d.stop().catch(() => {})
        d.disconnect()
      }
    },
    [],
  )

  return { status, error, battery, connect, disconnect, tare, subscribe, last }
}

/** Kurze Pieptöne für Countdown / Start / Ende. */
let ctx: AudioContext | null = null
export function beep(freq = 880, ms = 120) {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') ctx.resume()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = freq
    g.gain.value = 0.15
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + ms / 1000)
  } catch {
    /* ignore */
  }
}

/** Bildschirm während des Trainings anlassen. Das Gerät hebt die Sperre beim Wechsel in eine andere App auf, darum danach neu anfordern. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let on = true
    const request = () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return
      navigator.wakeLock.request('screen').then(
        (l) => {
          if (on) lock = l
          else void l.release().catch(() => {})
        },
        () => {},
      )
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      on = false
      document.removeEventListener('visibilitychange', request)
      lock?.release().catch(() => {})
    }
  }, [active])
}
