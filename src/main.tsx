import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'
import { askPersist } from './lib/device'
import { applyTheme } from './lib/theme'
import { StoreProvider, loadBoot } from './lib/store'

applyTheme()
askPersist()

// Erst den gespeicherten Stand laden, dann zeichnen: so geht beim Start nichts Ungesendetes verloren
void loadBoot().then((boot) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <StoreProvider boot={boot}>
          <App />
        </StoreProvider>
      </ErrorBoundary>
    </StrictMode>,
  ),
)
