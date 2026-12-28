import { useEffect } from 'react'

/** Während eines Trainings Kopfzeile und Navigation ausblenden (siehe index.css, data-training). */
export function useTrainingMode(active: boolean) {
  useEffect(() => {
    if (!active) return
    document.documentElement.dataset.training = '1'
    return () => {
      delete document.documentElement.dataset.training
    }
  }, [active])
}
