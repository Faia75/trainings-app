// Export aller auf dem Gerät gespeicherten Daten, funktioniert auch, wenn die Oberfläche abgestürzt ist.
import { loadBoot } from './store'
import { applyOp, isFileOp } from './outbox'

export async function downloadBackup() {
  const b = await loadBoot()
  let list = Object.values(b.files.sessions).flatMap((f) => f.data)
  for (const op of b.outbox) if (!isFileOp(op)) list = applyOp(list, op)
  const data = { exported: new Date().toISOString(), sessions: list, config: b.pendingConfig?.mine ?? b.config, checks: b.checks, outbox: b.outbox }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = `training-export-${data.exported.slice(0, 10)}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
