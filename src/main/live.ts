/**
 * Live lookups for a launcher that asks again as the user types (Alfred).
 *
 * The launcher polls with the whole query each time. The same text returns the
 * lookup's current state; different text cancels the old lookup and, after a
 * short pause, starts the new one, so a burst of keystrokes costs one model call.
 *
 * The answer is shown in the regular popup, docked under the launcher's window.
 * The launcher keeps polling while it is open, so when the polls stop (the user
 * closed it) the popup goes away too — unless Return handed it over to stay.
 */
import { net } from 'electron'
import type { ExplainState, Explanation } from '../shared/types.js'
import { detectMode, SectionParser } from '../core/explain.js'
import { withDictionaryPronunciations } from '../core/pronunciation.js'
import { getSecret } from '../core/config.js'
import { createLlmProvider, describeError } from '../providers/llm/registry.js'
import { OutputLimitError } from '../providers/llm/types.js'
import type { LiveSnapshot } from '../core/alfred.js'
import { prepareLookup } from './session.js'
import { hidePopup, isPopupVisible, showPopupDocked, armPopupEscape, updatePopup } from './popup.js'
import { floatingWindowOf } from './native/windows-macos.js'

/** Long enough to skip the words of a sentence still being typed. */
export const LIVE_DEBOUNCE_MS = 350
/** The launcher polls several times a second; this much silence means it closed. */
const LAUNCHER_GONE_MS = 1200
/** How often to check that the launcher window is still on screen. */
const WINDOW_CHECK_MS = 40
/**
 * How long the launcher window may be gone before the panel closes. Return also
 * closes it, and its hand-off (translate.sh) needs a moment to arrive and adopt
 * the panel, so the panel must not vanish the instant the window does.
 */
const WINDOW_GONE_GRACE_MS = 80
const LAUNCHER_OWNER = 'Alfred'

interface LiveLookup extends LiveSnapshot {
  controller: AbortController
  timer: NodeJS.Timeout | null
  model?: string
  cached?: boolean
}

let current: LiveLookup | null = null
let lastPoll = 0
let watchdog: NodeJS.Timeout | null = null
/** True while the popup on screen belongs to a live lookup. */
let livePopup = false
/** When the launcher window was first seen missing, or null while it is up. */
let windowGoneSince: number | null = null

function snapshot(lookup: LiveLookup): LiveSnapshot {
  const { text, mode, status, explanation, error } = lookup
  return { text, mode, status, explanation, error }
}

function popupState(lookup: LiveLookup): ExplainState {
  const base = { mode: lookup.mode, text: lookup.text, explanation: lookup.explanation, model: lookup.model }
  switch (lookup.status) {
    case 'waiting':
      return { ...base, status: 'capturing', captureProgress: 'Waiting for you to finish typing…' }
    case 'streaming':
      return { ...base, status: 'streaming' }
    case 'done':
      return { ...base, status: 'done', cached: lookup.cached }
    case 'error':
      return { ...base, status: 'error', error: lookup.error }
  }
}

/** Show the lookup docked under the launcher, if its window can be found. */
function render(lookup: LiveLookup): void {
  if (lookup !== current) return
  const anchor = floatingWindowOf(LAUNCHER_OWNER)
  if (anchor) {
    showPopupDocked(popupState(lookup), anchor)
    livePopup = true
  } else if (livePopup) {
    updatePopup(popupState(lookup))
  }
}

/**
 * Close the panel as soon as the launcher closes. The launcher's window going
 * away is the quick signal; its polls stopping is the backstop.
 */
function startWatchdog(): void {
  if (watchdog) return
  windowGoneSince = null
  watchdog = setInterval(() => {
    const now = Date.now()
    if (now - lastPoll >= LAUNCHER_GONE_MS) {
      endLiveSession(true)
      return
    }
    if (!livePopup) return
    if (floatingWindowOf(LAUNCHER_OWNER)) {
      windowGoneSince = null
    } else if (windowGoneSince === null) {
      windowGoneSince = now
    } else if (now - windowGoneSince >= WINDOW_GONE_GRACE_MS) {
      endLiveSession(true)
    }
  }, WINDOW_CHECK_MS)
}

/** Stop the live session; `hide` also closes its popup. */
function endLiveSession(hide: boolean): void {
  if (watchdog) clearInterval(watchdog)
  watchdog = null
  cancelLiveLookup()
  if (hide && livePopup && isPopupVisible()) hidePopup()
  livePopup = false
}

/**
 * The launcher is handing the text over for good (Return). If the live popup is
 * showing that text, keep it where it is and let Escape close it from now on.
 * Returns whether it did, so the caller can update it in place.
 */
export function adoptLivePopup(text: string): boolean {
  const adopt = livePopup && isPopupVisible() && current?.text === text.trim()
  livePopup = false
  if (watchdog) clearInterval(watchdog)
  watchdog = null
  cancelLiveLookup()
  if (adopt) armPopupEscape()
  return adopt
}

export function liveLookup(raw: string): LiveSnapshot | null {
  lastPoll = Date.now()
  startWatchdog()
  const text = raw.trim()
  if (!text) {
    cancelLiveLookup()
    if (livePopup && isPopupVisible()) hidePopup()
    livePopup = false
    return null
  }
  if (current && current.text === text) {
    render(current)
    return snapshot(current)
  }

  cancelLiveLookup()
  const mode = detectMode(text)
  const { key, model, explanations } = prepareLookup({ mode, text })
  const lookup: LiveLookup = {
    text, mode, status: 'waiting', explanation: {}, model,
    controller: new AbortController(), timer: null
  }
  current = lookup

  const cached = explanations.get(key)
  if (cached) {
    lookup.status = 'done'
    lookup.explanation = cached
    lookup.cached = true
  } else {
    lookup.timer = setTimeout(() => {
      lookup.timer = null
      void stream(lookup)
    }, LIVE_DEBOUNCE_MS)
  }
  render(lookup)
  return snapshot(lookup)
}

export function cancelLiveLookup(): void {
  if (!current) return
  if (current.timer) clearTimeout(current.timer)
  current.controller.abort()
  current = null
}

async function stream(lookup: LiveLookup): Promise<void> {
  const { req, config, model, key, unverifiedIpa, explanations } =
    prepareLookup({ mode: lookup.mode, text: lookup.text })
  const { signal } = lookup.controller
  lookup.status = 'streaming'
  render(lookup)
  const parser = new SectionParser()
  try {
    const provider = createLlmProvider(config, getSecret(config.llm.provider), model,
      config.llm.provider === 'azure'
        ? (input, init) => net.fetch(input instanceof URL ? input.href : input, init)
        : undefined)
    for await (const chunk of provider.explain(req, signal)) {
      if (signal.aborted) return
      lookup.explanation = parser.push(chunk)
      render(lookup)
    }
    if (signal.aborted) return
    const parsed = parser.end()
    const finished: Explanation = withDictionaryPronunciations(req, parsed, true, unverifiedIpa)
    lookup.explanation = finished
    lookup.status = 'done'
    if (Object.keys(parsed).length > 0) explanations.set(key, finished)
  } catch (err) {
    if (signal.aborted) return
    const partial = parser.end()
    if (err instanceof OutputLimitError && Object.keys(partial).length > 0) {
      lookup.explanation = partial
      lookup.status = 'done'
    } else {
      const e = describeError(config.llm.provider, err)
      lookup.status = 'error'
      lookup.error = [e.message, e.hint].filter(Boolean).join(' ')
    }
  }
  render(lookup)
}
