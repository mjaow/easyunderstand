import { describe, it, expect } from 'vitest'
import { alfredOutput, ALFRED_RERUN_SECONDS, type LiveSnapshot } from '../src/core/alfred.js'

const live = (p: Partial<LiveSnapshot>): LiveSnapshot => ({
  text: 'hello there', mode: 'passage', status: 'streaming', explanation: {}, ...p
})

describe('alfredOutput', () => {
  it('asks for text when the query is empty', () => {
    const out = alfredOutput('  ', null)
    expect(out.items[0]!.valid).toBe(false)
  })

  it('shows one row with progress while the answer is pending', () => {
    expect(alfredOutput('hello there', live({ status: 'waiting' })).items[0]!.title).toMatch(/finish typing/)
    expect(alfredOutput('hello there', live({})).items[0]!.title).toBe('Translating…')
  })

  it('keeps polling while open, so the app can tell when Alfred closes', () => {
    const done = alfredOutput('hello there', live({ status: 'done', explanation: { zh: '你好' } }))
    expect(done.rerun).toBe(ALFRED_RERUN_SECONDS)
  })

  it('puts the translation in a single row; Return keeps the panel, ⌘Return copies', () => {
    const out = alfredOutput('hello there', live({
      status: 'done', explanation: { zh: '你好', en: 'Hi', notable: ['there · 那里'] }
    }))
    expect(out.items).toHaveLength(1)
    const [row] = out.items
    expect(row!.title).toBe('你好')
    expect(row!.arg).toBe('hello there')
    expect(row!.mods?.['cmd']?.arg).toBe('你好\nHi')
    expect(row!.mods?.['cmd']?.valid).toBe(true)
  })

  it('cannot copy before there is a translation', () => {
    expect(alfredOutput('hello there', live({})).items[0]!.mods?.['cmd']?.valid).toBe(false)
  })

  it('shows the error in the row', () => {
    const [row] = alfredOutput('hello there', live({ status: 'error', error: 'No API key.' })).items
    expect(row!.title).toBe('Could not translate')
    expect(row!.subtitle).toBe('No API key.')
  })
})
