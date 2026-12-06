/**
 * Where another app's window is on screen, from the Core Graphics window list.
 *
 * Used to dock the live popup under Alfred's search window. A window's owner and
 * bounds are readable without Screen Recording permission; only its title is
 * not, and that is never asked for. Elsewhere (Windows) every call returns null.
 */
import koffi from 'koffi'
import { cfString, objc, type Ref } from './objc.js'

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

const kCGWindowListOptionOnScreenOnly = 1 << 0
const kCGWindowListExcludeDesktopElements = 1 << 4
const kCFNumberIntType = 9


interface Bindings {
  copyWindowInfo: (option: number, relativeTo: number) => Ref
  arrayCount: (array: Ref) => number
  arrayAt: (array: Ref, index: number) => Ref
  dictGet: (dict: Ref, key: Ref) => Ref
  numberGet: (num: Ref, type: number, out: number[]) => boolean
  rectFromDict: (dict: Ref, out: Record<string, number>) => boolean
  release: (obj: Ref) => void
  stringGetCString: (s: Ref, buffer: Buffer, size: number, encoding: number) => boolean
  keys: { owner: Ref; bounds: Ref; layer: Ref }
}

let bindings: Bindings | null = null
let attempted = false

function load(): Bindings | null {
  if (attempted) return bindings
  attempted = true
  if (process.platform !== 'darwin') return null
  try {
    const o = objc()
    if (!o) return null
    const cg = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics')
    const cf = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation')
    // Declared here rather than at import, so nothing native runs off macOS.
    const CGRect = koffi.struct('WinListCGRect', {
      x: 'double', y: 'double', width: 'double', height: 'double'
    })
    bindings = {
      copyWindowInfo: cg.func('CGWindowListCopyWindowInfo', 'void *', ['uint32', 'uint32']),
      arrayCount: cf.func('CFArrayGetCount', 'int64', ['void *']),
      arrayAt: cf.func('CFArrayGetValueAtIndex', 'void *', ['void *', 'int64']),
      dictGet: cf.func('CFDictionaryGetValue', 'void *', ['void *', 'void *']),
      numberGet: cf.func('CFNumberGetValue', 'bool', ['void *', 'int64', koffi.out(koffi.pointer('int32'))]),
      rectFromDict: cg.func('CGRectMakeWithDictionaryRepresentation', 'bool',
        ['void *', koffi.out(koffi.pointer(CGRect))]),
      release: o.release,
      stringGetCString: o.stringGetCString,
      // Dictionary lookups compare keys by value, so equal CFStrings stand in for
      // the kCGWindow* constants. Created once and kept for the app's lifetime.
      keys: {
        owner: cfString('kCGWindowOwnerName'),
        bounds: cfString('kCGWindowBounds'),
        layer: cfString('kCGWindowLayer')
      }
    }
  } catch (err) {
    console.error('[windows-macos] could not load the window list:', err)
    bindings = null
  }
  return bindings
}

function readString(b: Bindings, value: Ref): string {
  if (!value) return ''
  const buffer = Buffer.alloc(256)
  if (!b.stringGetCString(value, buffer, buffer.length, 0x08000100)) return ''
  const end = buffer.indexOf(0)
  return buffer.toString('utf8', 0, end < 0 ? buffer.length : end)
}

/**
 * The largest on-screen window of the named app above the normal window layer,
 * in screen points with the origin at the top left of the main display — the same
 * coordinates Electron's screen module uses.
 */
export function floatingWindowOf(owner: string): WindowBounds | null {
  const b = load()
  if (!b) return null
  const list = b.copyWindowInfo(
    kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, 0)
  if (!list) return null
  try {
    let best: WindowBounds | null = null
    const count = b.arrayCount(list)
    for (let i = 0; i < count; i++) {
      const info = b.arrayAt(list, i)
      if (readString(b, b.dictGet(info, b.keys.owner)) !== owner) continue
      const layer = [0]
      const layerRef = b.dictGet(info, b.keys.layer)
      if (!layerRef || !b.numberGet(layerRef, kCFNumberIntType, layer) || layer[0]! <= 0) continue
      const boundsRef = b.dictGet(info, b.keys.bounds)
      const rect = { x: 0, y: 0, width: 0, height: 0 }
      if (!boundsRef || !b.rectFromDict(boundsRef, rect)) continue
      if (rect.width < 100 || rect.height < 30) continue
      if (!best || rect.width * rect.height > best.width * best.height) best = { ...rect }
    }
    return best
  } finally {
    b.release(list)
  }
}
