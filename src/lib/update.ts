// Neue Version der App: Der Service Worker lädt sie im Hintergrund, eine offene Seite läuft aber mit der alten weiter.
// Damit nicht jedes Gerät einen anderen Stand zeigt, sucht die App bei jeder Rückkehr danach und bietet das Neuladen an.
import { useEffect, useState } from 'react'

export function useNewVersion(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!sw) return
    let first = !sw.controller // Beim allerersten Besuch übernimmt der Service Worker ebenfalls, das ist keine neue Version
    const changed = () => {
      if (!first) setReady(true)
      first = false
    }
    const look = () => {
      if (document.visibilityState === 'visible') void sw.getRegistration().then((r) => r?.update()).catch(() => {}) // ohne Netz beim nächsten Mal
    }
    sw.addEventListener('controllerchange', changed)
    document.addEventListener('visibilitychange', look)
    return () => {
      sw.removeEventListener('controllerchange', changed)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  return ready
}
