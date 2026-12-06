import { describe, it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const script = resolve('scripts/install-alfred.sh')
const repo = resolve('.')

// The installer is a macOS shell script; Windows has no Alfred and never runs it.
describe.skipIf(process.platform !== 'darwin')('install-alfred.sh', () => {
  function fakeHome(syncedPrefs?: string): { home: string; prefs: string } {
    const home = mkdtempSync(join(tmpdir(), 'eu-alfred-'))
    const support = join(home, 'Library/Application Support/Alfred')
    const prefs = syncedPrefs ?? join(support, 'Alfred.alfredpreferences')
    mkdirSync(support, { recursive: true })
    mkdirSync(prefs, { recursive: true })
    writeFileSync(join(support, 'prefs.json'), JSON.stringify({ current: prefs }))
    return { home, prefs }
  }

  function installed(prefs: string): string {
    return readFileSync(join(prefs, 'workflows/user.workflow.EASYUNDERSTAND-TSL/info.plist'), 'utf8')
  }

  it('points the workflow at this copy of the app', () => {
    const { home, prefs } = fakeHome()
    execFileSync('bash', [script], { env: { ...process.env, HOME: home } })
    const plist = installed(prefs)
    expect(plist).not.toContain('__EASYUNDERSTAND_DIR__')
    expect(plist).toContain(`"${repo}/scripts/alfred-filter.sh" "$1"`)
    expect(plist).toContain(`"${repo}/scripts/translate.sh" "$1"`)
  })

  it('follows synced Alfred preferences', () => {
    const synced = join(mkdtempSync(join(tmpdir(), 'eu-sync-')), 'Alfred.alfredpreferences')
    const { home } = fakeHome(synced)
    execFileSync('bash', [script], { env: { ...process.env, HOME: home } })
    expect(installed(synced)).toContain('alfred-filter.sh')
  })

  it('explains when Alfred is missing', () => {
    const home = mkdtempSync(join(tmpdir(), 'eu-none-'))
    expect(() => execFileSync('bash', [script], { env: { ...process.env, HOME: home }, stdio: 'pipe' }))
      .toThrow(/Alfred preferences not found/)
  })
})
