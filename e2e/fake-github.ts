import type { Page } from '@playwright/test'

export type Files = Record<string, unknown>

/** Bildet die GitHub-Contents-API im Speicher nach, inklusive Versionsprüfung (sha) und Fehlern. */
export async function fakeGithub(page: Page, initial: Files) {
  let n = 0
  const files = new Map(Object.entries(initial).map(([k, v]) => [k, { sha: `s${++n}`, data: v }]))
  const gh = {
    mode: 'ok' as 'ok' | '401' | 'offline',
    reads: 0,
    trees: 0,
    dispatched: [] as string[],
    get: <T = unknown>(path: string) => files.get(path)?.data as T,
    clear: () => files.clear(),
    set: (path: string, data: unknown) => files.set(path, { sha: `s${++n}`, data }),
  }
  await page.route('https://api.github.com/**', async (route) => {
    const req = route.request()
    if (gh.mode === 'offline') return route.abort('internetdisconnected')
    if (gh.mode === '401') return route.fulfill({ status: 401, json: { message: 'Bad credentials' } })
    if (req.url().includes('/git/trees/')) {
      gh.trees++
      return route.fulfill({ json: { truncated: false, tree: [...files].map(([p, f]) => ({ path: p, type: 'blob', sha: f.sha })) } })
    }
    if (/repos\/[^/]+\/[^/]+$/.test(req.url())) return route.fulfill({ json: { permissions: { push: true } } })
    if (req.url().endsWith('/dispatches')) {
      gh.dispatched.push((req.postDataJSON() as { event_type: string }).event_type)
      return route.fulfill({ status: 204 })
    }
    const path = decodeURIComponent(/contents\/([^?]*)/.exec(req.url())?.[1] ?? '')
    const cur = files.get(path)
    if (req.method() === 'PUT') {
      const body = req.postDataJSON() as { content: string; sha?: string }
      if (cur && body.sha !== cur.sha) return route.fulfill({ status: 409, json: { message: 'sha mismatch' } })
      gh.set(path, JSON.parse(Buffer.from(body.content, 'base64').toString()))
      return route.fulfill({ json: { content: { sha: files.get(path)!.sha } } })
    }
    gh.reads++
    if (!cur) return route.fulfill({ status: 404, json: { message: 'Not Found' } })
    return route.fulfill({ json: { sha: cur.sha, content: Buffer.from(JSON.stringify(cur.data)).toString('base64') } })
  })
  await page.addInitScript(() => {
    if (!localStorage.getItem('ta-github') && !sessionStorage.getItem('abgemeldet')) localStorage.setItem('ta-github', JSON.stringify({ owner: 'test', repo: 'test', token: 'test' }))
    if (!localStorage.getItem('ta-gather-ms')) localStorage.setItem('ta-gather-ms', '0') // Änderungen sofort hochladen
    localStorage.setItem('ta-demo-force', '1') // Demo-Tindeq ohne Bluetooth
  })
  return gh
}
