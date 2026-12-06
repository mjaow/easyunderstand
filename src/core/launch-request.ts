/**
 * Text handed to the app from outside, such as a Spotlight shortcut running
 * `scripts/translate.sh "some sentence"`.
 *
 * The launcher starts a second Electron process with `--translate=<text>`. That
 * process cannot run the lookup itself (the first instance owns the popup and
 * the hotkeys), so it passes the text to the running instance and quits.
 */
export const TRANSLATE_FLAG = '--translate'

/** Long enough for a few paragraphs; a launcher must not be a way to send a book. */
export const MAX_TRANSLATE_CHARS = 8000

export interface LaunchRequest {
  translate: string
}

function clean(text: string): string | null {
  const trimmed = text.trim()
  return trimmed ? trimmed.slice(0, MAX_TRANSLATE_CHARS) : null
}

/**
 * Read `--translate=<text>` or `--translate <text>` from a command line.
 * The `=` form is what the launcher uses: Chromium may reorder positional
 * arguments, but never splits a switch from its value.
 */
export function translateTextFromArgv(argv: readonly string[]): string | null {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (arg.startsWith(`${TRANSLATE_FLAG}=`)) return clean(arg.slice(TRANSLATE_FLAG.length + 1))
    if (arg === TRANSLATE_FLAG) return clean(argv.slice(i + 1).join(' '))
  }
  return null
}

/** The payload a second instance sends through `requestSingleInstanceLock`. */
export function translateTextFromLaunchData(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const value = (data as Partial<LaunchRequest>).translate
  return typeof value === 'string' ? clean(value) : null
}
