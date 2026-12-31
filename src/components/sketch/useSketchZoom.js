import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { clampZoom, fitZoom, steppedZoom, wheelZoom } from '../../lib/sketchView'

const PAGE = '[data-testid="rotated-page"]'

// The page box a height of the window falls on, or the nearest one
function pageAt(stack, y) {
  let best = null
  let nearest = Infinity
  for (const box of stack?.querySelectorAll(PAGE) ?? []) {
    const rect = box.getBoundingClientRect()
    const away = Math.max(rect.top - y, y - rect.bottom, 0)
    if (away < nearest) {
      best = box
      nearest = away
    }
  }
  return best
}

/**
 * The sketch workspace's zoom (Simplified Smart PIR): one for every page, 100% on every load. Ctrl- or Cmd-wheel (a
 * trackpad's pinch too) over the pages zooms about the pointer; Ctrl or Cmd with + and − by stops, with 0 to fit, about
 * the middle of the window; + and − alone do the same, and 0 alone goes back to 100% (none of them with a dialog or a menu
 * open, nor the plain ones while typing). What is under that point stays under it.
 * Takes stackRef (the pages' element), roomAbove() (the height the sticky toolbar takes) and onFitted() (called once a
 * page fits, to bring it to the top).
 * Returns {zoom, zoomIn(), zoomOut(), fit(), reset()}.
 */
export default function useSketchZoom({ stackRef, roomAbove, onFitted }) {
  const [zoom, setZoom] = useState(1)
  const current = useRef(1)
  const after = useRef(null) // what to do once the new zoom is laid out

  const zoomTo = useCallback((next, at, fitted = false) => {
    if (next === current.current) {
      if (fitted) onFitted?.()
      return
    }
    const stack = stackRef.current
    const y = at?.y ?? window.innerHeight / 2
    const box = pageAt(stack, y)
    if (box) {
      const rect = box.getBoundingClientRect()
      const room = box.parentElement.getBoundingClientRect()
      const x = at?.x ?? room.left + room.width / 2
      const across = rect.width > 0 ? (x - rect.left) / rect.width : 0.5
      const down = rect.height > 0 ? (y - rect.top) / rect.height : 0.5
      after.current = fitted ? onFitted : () => {
        const now = box.getBoundingClientRect()
        box.parentElement.scrollLeft += now.left + across * now.width - x
        window.scrollBy(0, box.getBoundingClientRect().top + down * now.height - y)
      }
    }
    current.current = next
    setZoom(next)
  }, [stackRef, onFitted])

  useLayoutEffect(() => {
    after.current?.()
    after.current = null
  }, [zoom])

  const fit = () => {
    const box = pageAt(stackRef.current, window.innerHeight / 2)
    if (!box) return
    const shown = box.getBoundingClientRect()
    zoomTo(fitZoom(shown, current.current, {
      width: box.parentElement.clientWidth, height: window.innerHeight - roomAbove() - 24,
    }), null, true)
  }
  const step = (direction) => zoomTo(steppedZoom(current.current, direction))
  const reset = () => zoomTo(clampZoom(1))
  const actions = useRef({})
  actions.current = { fit, step, reset }

  useEffect(() => {
    const stack = stackRef.current
    if (!stack) return undefined
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return // a plain wheel scrolls the pages
      e.preventDefault()
      zoomTo(wheelZoom(current.current, e), { x: e.clientX, y: e.clientY })
    }
    stack.addEventListener('wheel', onWheel, { passive: false })
    return () => stack.removeEventListener('wheel', onWheel)
  }, [stackRef, zoomTo])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.altKey || document.querySelector('[role="dialog"], [role="menu"]')) return
      const plain = !e.ctrlKey && !e.metaKey
      if (plain && (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) || e.target?.isContentEditable)) return
      const act = { '=': () => actions.current.step(1), '+': () => actions.current.step(1), '-': () => actions.current.step(-1),
        _: () => actions.current.step(-1), 0: () => (plain ? actions.current.reset() : actions.current.fit()) }[e.key]
      if (!act) return
      e.preventDefault()
      act()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return { zoom, zoomIn: () => step(1), zoomOut: () => step(-1), fit, reset }
}
