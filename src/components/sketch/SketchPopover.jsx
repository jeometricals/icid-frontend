import { useEffect, useLayoutEffect, useRef, useState } from 'react'

const GAP = 12

/**
 * A small form beside the spot of the sketch that was clicked (Simplified Smart PIR), kept inside the window; Esc or
 * Cancel closes it. It stays the same size whatever the sketch's zoom.
 * Props: at ({x, y} in the window), title, onClose, onSubmit (the form's; none: no form), children.
 */
export default function SketchPopover({ at, title, onClose, onSubmit, children }) {
  const box = useRef(null)
  const [place, setPlace] = useState({ left: at.x + GAP, top: at.y + GAP })
  const close = useRef(onClose)
  close.current = onClose

  useLayoutEffect(() => {
    const { width, height } = box.current.getBoundingClientRect()
    setPlace({
      left: Math.max(GAP, Math.min(at.x + GAP, window.innerWidth - width - GAP)),
      top: Math.max(GAP, Math.min(at.y + GAP, window.innerHeight - height - GAP)),
    })
  }, [at.x, at.y])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close.current()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [])

  return (
    <form ref={box} role="dialog" aria-label={title} style={place}
      onSubmit={(e) => { e.preventDefault(); onSubmit?.() }}
      className="fixed z-30 w-72 space-y-3 rounded-lg border border-gray-300 bg-white p-4 text-sm shadow-xl">
      <h3 className="font-semibold text-gray-900">{title}</h3>
      {children}
    </form>
  )
}
