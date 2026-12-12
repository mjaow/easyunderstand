import { describe, expect, it } from 'vitest'
import { placeInWindow, placeNearPoint, placeNearSelection } from '../src/main/popup-placement.js'

const size = { width: 400, height: 180 }
/** A second display to the right of a 1440-wide main one. */
const second = { x: 1440, y: 0, width: 1920, height: 1080 }

describe('popup placement', () => {
  it('opens below-right of the pointer and flips at the screen edges', () => {
    expect(placeNearPoint({ x: 1500, y: 100 }, size, second)).toEqual({ x: 1518, y: 118 })
    expect(placeNearPoint({ x: 3300, y: 1000 }, size, second)).toEqual({ x: 2882, y: 802 })
  })

  it('opens just below the selection, on the selection\'s display', () => {
    const selection = { x: 1700, y: 300, width: 240, height: 20 }
    expect(placeNearSelection(selection, size, second)).toEqual({ x: 1700, y: 328 })
  })

  it('opens above a selection near the bottom of the display', () => {
    const selection = { x: 1700, y: 1000, width: 240, height: 20 }
    expect(placeNearSelection(selection, size, second)).toEqual({ x: 1700, y: 812 })
  })

  it('stays on the display when the selection runs past its edge', () => {
    const selection = { x: 3200, y: 300, width: 400, height: 20 }
    expect(placeNearSelection(selection, size, second)).toEqual({ x: 2952, y: 328 })
  })

  it('uses the window\'s top-right corner when only the window is known', () => {
    const window = { x: 1500, y: 60, width: 1200, height: 800 }
    expect(placeInWindow(window, size, second)).toEqual({ x: 2276, y: 84 })
    // A maximised window overhangs the display; the popup still lands inside it.
    expect(placeInWindow({ x: 1432, y: -8, width: 1936, height: 1096 }, size, second)).toEqual({ x: 2944, y: 16 })
  })
})
