/**
 * A local control socket for launchers such as Alfred.
 *
 * A Unix socket in the app's data folder, readable only by this user, so no
 * port is opened and no other account can send requests. `curl --unix-socket`
 * reaches it from a shell script.
 */
import { createServer, type Server } from 'node:http'
import { chmodSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { alfredOutput } from '../core/alfred.js'
import { MAX_TRANSLATE_CHARS } from '../core/launch-request.js'
import { liveLookup, cancelLiveLookup } from './live.js'
import { explainText } from './session.js'

export function controlSocketPath(): string {
  return join(app.getPath('userData'), 'control.sock')
}

let server: Server | null = null

export function startControlServer(): void {
  // Launchers that use it (Alfred, Spotlight) are macOS only.
  if (process.platform !== 'darwin' || server) return
  const path = controlSocketPath()
  // A socket left by a crashed run would make listen() fail with EADDRINUSE.
  rmSync(path, { force: true })

  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    // translate.sh's fast path: hand text to the running app without starting a
    // second Electron process. From Alfred's Return, this adopts the live panel.
    if (req.method === 'GET' && url.pathname === '/translate') {
      const text = (url.searchParams.get('q') ?? '').slice(0, MAX_TRANSLATE_CHARS)
      if (text.trim()) void explainText(text)
      res.writeHead(text.trim() ? 204 : 400).end()
      return
    }
    if (req.method !== 'GET' || url.pathname !== '/alfred') {
      res.writeHead(404).end()
      return
    }
    const query = (url.searchParams.get('q') ?? '').slice(0, MAX_TRANSLATE_CHARS)
    const live = liveLookup(query)
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(alfredOutput(query, live)))
  })
  server.on('error', (err) => console.error('[control] socket failed:', err))
  server.listen(path, () => {
    try {
      chmodSync(path, 0o600)
    } catch (err) {
      console.error('[control] could not restrict socket:', err)
    }
  })
}

/** Only the instance that owns the socket removes it; a hand-off process must not. */
export function stopControlServer(): void {
  if (!server) return
  cancelLiveLookup()
  server.close()
  server = null
  rmSync(controlSocketPath(), { force: true })
}
