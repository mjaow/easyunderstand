import { clipboardSequence, cursorPosition, leftButtonState, type Point } from './native/index.js'
import { describeFocusedApp } from './native/macos.js'

// OpenCode copies on mouse-up, before the hotkey. Track only the pasteboard
// generation, never clipboard contents, until the user requests a translation.
const inTerminal = (): boolean => describeFocusedApp('bundleIdentifier') === 'com.apple.Terminal'
let timer: NodeJS.Timeout | undefined
let down = false
let drag: { start: Point; before: number } | undefined
let released: { at: number; before: number; copied?: number } | undefined

function sample(): void {
  const pressed = leftButtonState().down
  if (pressed !== down) {
    down = pressed
    if (pressed) {
      released = undefined
      drag = inTerminal() ? { start: cursorPosition(), before: clipboardSequence() } : undefined
    } else if (drag) {
      const { start, before } = drag
      drag = undefined
      const end = cursorPosition()
      if (Math.hypot(end.x - start.x, end.y - start.y) >= 3 && inTerminal()) {
        released = { at: Date.now(), before }
      }
    }
  }
  if (!released) return
  const age = Date.now() - released.at
  if (age > 8000 || (released.copied === undefined && age > 450)) {
    released = undefined
  } else if (released.copied === undefined) {
    const sequence = clipboardSequence()
    if (sequence !== released.before) released.copied = sequence
  }
}

export function watchTerminalSelection(enabled: boolean): void {
  if (timer) clearInterval(timer)
  down = false
  drag = released = undefined
  timer = enabled ? setInterval(sample, 25) : undefined
}

export function takeTerminalSelection(): number | undefined {
  if (!timer) return
  sample()
  const sequence = released?.copied
  released = undefined
  if (sequence !== undefined && inTerminal() && clipboardSequence() === sequence) return sequence
}
