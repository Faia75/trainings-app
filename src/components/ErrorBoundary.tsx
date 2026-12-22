import { Component, type ReactNode } from 'react'
import { downloadBackup } from '../lib/backup'

/** Fängt Abstürze einer Ansicht ab: statt einer leeren Seite gibt es "Neu laden" und einen Datenexport. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="app">
        <main className="page crash">
          <h2>Da ist etwas schiefgelaufen</h2>
          <p>Deine Einträge sind auf diesem Gerät gespeichert. Lade die App neu. Bleibt der Fehler, sichere zuerst deine Daten.</p>
          <div className="actions">
            <button className="btn primary" onClick={() => ((location.hash = '#/heute'), location.reload())}>
              Neu laden
            </button>
            <button className="btn" onClick={() => void downloadBackup()}>
              Daten exportieren
            </button>
          </div>
          <p className="hint">{error.message}</p>
        </main>
      </div>
    )
  }
}
