import { useEffect, useRef } from 'react'

/**
 * What a toolbar dropdown does while it is open: a click outside closes it, and so does Esc, which goes back to its button
 * and is taken before the page's shortcuts see it.
 * Takes open and onClose(). Returns {box, trigger}: refs for the element around the button and its dropdown, and the button.
 */
export default function useDropdown(open, onClose) {
  const box = useRef(null)
  const trigger = useRef(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!box.current?.contains(e.target)) close.current() }
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      close.current()
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])
  return { box, trigger }
}
