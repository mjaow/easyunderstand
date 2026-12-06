import { describe, it, expect } from 'vitest'
import {
  MAX_TRANSLATE_CHARS,
  translateTextFromArgv,
  translateTextFromLaunchData
} from '../src/core/launch-request.js'

describe('translateTextFromArgv', () => {
  it('reads the = form, keeping spaces and leading dashes', () => {
    expect(translateTextFromArgv(['electron', '.', '--translate=- not a flag, a sentence'])).toBe(
      '- not a flag, a sentence'
    )
  })

  it('reads the separated form as the rest of the command line', () => {
    expect(translateTextFromArgv(['electron', '.', '--translate', 'hello', 'world'])).toBe('hello world')
  })

  it('ignores a missing or blank value', () => {
    expect(translateTextFromArgv(['electron', '.'])).toBeNull()
    expect(translateTextFromArgv(['electron', '.', '--translate=   '])).toBeNull()
    expect(translateTextFromArgv(['electron', '.', '--translated=hi'])).toBeNull()
  })

  it('caps very long text', () => {
    const text = translateTextFromArgv([`--translate=${'a'.repeat(MAX_TRANSLATE_CHARS + 50)}`])
    expect(text).toHaveLength(MAX_TRANSLATE_CHARS)
  })
})

describe('translateTextFromLaunchData', () => {
  it('accepts only a string payload', () => {
    expect(translateTextFromLaunchData({ translate: ' bonjour ' })).toBe('bonjour')
    expect(translateTextFromLaunchData({ translate: 3 })).toBeNull()
    expect(translateTextFromLaunchData(null)).toBeNull()
    expect(translateTextFromLaunchData('hi')).toBeNull()
  })
})
