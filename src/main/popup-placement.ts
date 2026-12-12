/**
 * Where the popup goes, as arithmetic on rectangles — no Electron, so it can be
 * tested without a screen.
 *
 * All values are device-independent pixels with the origin at the top left.
 */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

/** Gap between the cursor and the popup, so it never sits under the pointer. */
export const CURSOR_OFFSET = 18
export const SCREEN_MARGIN = 8
/** Gap between the selected text and the popup. */
const SELECTION_GAP = 8
/** How far inside a window's corner the popup sits when only the window is known. */
const WINDOW_INSET = 24

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max))
}

/** Keep a popup of `size` inside `workArea`, rounded to whole pixels. */
function fit(x: number, y: number, size: Size, workArea: Rect): { x: number; y: number } {
  return {
    x: Math.round(clamp(x, workArea.x + SCREEN_MARGIN, workArea.x + workArea.width - size.width - SCREEN_MARGIN)),
    y: Math.round(clamp(y, workArea.y + SCREEN_MARGIN, workArea.y + workArea.height - size.height - SCREEN_MARGIN))
  }
}

/** Below-right of the pointer; flips to above or left when there isn't room. */
export function placeNearPoint(point: { x: number; y: number }, size: Size, workArea: Rect): { x: number; y: number } {
  let x = point.x + CURSOR_OFFSET
  let y = point.y + CURSOR_OFFSET
  if (x + size.width > workArea.x + workArea.width - SCREEN_MARGIN) x = point.x - size.width - CURSOR_OFFSET
  if (y + size.height > workArea.y + workArea.height - SCREEN_MARGIN) y = point.y - size.height - CURSOR_OFFSET
  // Clamp in case the flipped position also fell outside (small displays).
  return fit(x, y, size, workArea)
}

/** Just below the selected text, aligned with its left edge; above it when there isn't room. */
export function placeNearSelection(selection: Rect, size: Size, workArea: Rect): { x: number; y: number } {
  let y = selection.y + selection.height + SELECTION_GAP
  if (y + size.height > workArea.y + workArea.height - SCREEN_MARGIN) {
    const above = selection.y - size.height - SELECTION_GAP
    if (above >= workArea.y + SCREEN_MARGIN) y = above
  }
  return fit(selection.x, y, size, workArea)
}

/**
 * The window's top-right corner, when the app will not say where the selection is.
 * Text is read from the top left, so this is the corner least likely to cover it.
 */
export function placeInWindow(window: Rect, size: Size, workArea: Rect): { x: number; y: number } {
  return fit(window.x + window.width - size.width - WINDOW_INSET, window.y + WINDOW_INSET, size, workArea)
}
