/**
 * Alfred Script Filter output for a live lookup.
 *
 * Alfred shows one line per row, so each part of the answer gets its own row,
 * with the full text in Large Type (⌘L) and on copy (⌘C). While the answer is
 * still arriving, `rerun` asks Alfred to run the filter again shortly.
 */
import type { ExplainMode, Explanation } from '../shared/types.js'

export interface LiveSnapshot {
  text: string
  mode: ExplainMode
  status: 'waiting' | 'streaming' | 'done' | 'error'
  explanation: Explanation
  error?: string
}

export interface AlfredItem {
  uid?: string
  title: string
  subtitle?: string
  arg?: string
  valid?: boolean
  text?: { copy?: string; largetype?: string }
  mods?: Record<string, { arg?: string; subtitle?: string; valid?: boolean }>
}

export interface AlfredOutput {
  items: AlfredItem[]
  rerun?: number
  /** Keep the results in this order rather than Alfred's learned ranking. */
  skipknowledge?: boolean
}

/**
 * How often Alfred asks again, in seconds. It keeps asking for as long as it is
 * open, which is how the app knows to close the docked panel when Alfred closes.
 */
export const ALFRED_RERUN_SECONDS = 0.3

/**
 * One row in Alfred. The full answer is in the EasyUnderstand panel docked under
 * Alfred, so the row only carries the headline translation and what keys do.
 */
export function alfredOutput(query: string, live: LiveSnapshot | null): AlfredOutput {
  const text = query.trim()
  if (!text || !live) {
    return { items: [{ title: 'Type something to translate', subtitle: 'EasyUnderstand', valid: false }] }
  }

  const e = live.explanation
  const headline = e.zh ?? (live.status === 'error' ? 'Could not translate'
    : live.status === 'waiting' ? 'Waiting for you to finish typing…' : 'Translating…')
  const copy = [e.zh, e.en].filter(Boolean).join('\n')
  const item: AlfredItem = {
    uid: 'easyunderstand',
    title: headline,
    subtitle: live.status === 'error'
      ? live.error ?? 'Unknown error'
      : 'Return: keep the panel open · ⌘Return: copy the translation',
    arg: text,
    text: { copy: copy || text, largetype: copy || text },
    mods: { cmd: { arg: copy || text, subtitle: 'Copy the translation', valid: Boolean(copy) } }
  }
  return { items: [item], skipknowledge: true, rerun: ALFRED_RERUN_SECONDS }
}
