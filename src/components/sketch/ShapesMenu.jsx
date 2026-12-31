import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Shapes } from 'lucide-react'
import useDropdown from './useDropdown'

/**
 * The sketch toolbar's less used shapes, in a menu: "Shapes ▾" until one is picked, then that shape's name and icon, which
 * stay until another is picked. Picking one arms it, picking the armed one again disarms it. The arrows, Home and End move,
 * Enter picks, Esc or a click outside closes; the page's shortcuts wait while it is open.
 * Props: shapes ([{value, label, icon}]), activeShape (or null), onPick(shape or null), disabled.
 */
export default function ShapesMenu({ shapes, activeShape, onPick, disabled = false }) {
  const [open, setOpen] = useState(false)
  const [last, setLast] = useState(null) // the shape the button shows
  const menu = useRef(null)
  const { box, trigger } = useDropdown(open, () => setOpen(false))
  const shown = shapes.find(({ value }) => value === activeShape) ?? shapes.find(({ value }) => value === last)
  const active = shapes.some(({ value }) => value === activeShape)

  useEffect(() => { if (open) menu.current?.querySelector('[role="menuitemradio"]')?.focus() }, [open])

  const onKeyDown = (e) => {
    if (e.key === 'Tab') {
      setOpen(false)
      return
    }
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Escape') e.nativeEvent.stopImmediatePropagation()
    const items = Array.from(menu.current.querySelectorAll('[role="menuitemradio"]'))
    const at = items.indexOf(document.activeElement)
    const next = {
      ArrowDown: (at + 1) % items.length, ArrowUp: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1,
    }[e.key]
    if (next === undefined) return
    e.preventDefault()
    items[next].focus()
  }
  const pick = (value) => {
    setOpen(false)
    setLast(value)
    onPick(activeShape === value ? null : value)
    trigger.current?.focus()
  }

  return (
    <div ref={box} className="relative inline-flex">
      <button ref={trigger} type="button" disabled={disabled} aria-haspopup="menu" aria-expanded={open} aria-pressed={active}
        title={shown ? `${shown.label}: click the page to place one. Click here for the other shapes.` : 'Trapezoid, triangle, polygon, arc or corner quadrant'}
        onClick={() => setOpen(current => !current)}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1.5 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed ${
          active ? 'border-construction-600 bg-construction-50 text-construction-800' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>
        {shown?.icon ?? <Shapes className="h-4 w-4" aria-hidden="true" />}
        <span>{shown?.label ?? 'Shapes'}</span>
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <ul ref={menu} role="menu" aria-label="More shapes" onKeyDown={onKeyDown}
          className="absolute left-0 top-full z-30 mt-1 w-48 rounded-md border border-gray-200 bg-white py-1 shadow-lg">
          {shapes.map(({ value, label, icon }) => (
            <li key={value} role="none">
              <button type="button" role="menuitemradio" aria-checked={activeShape === value} onClick={() => pick(value)}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-gray-50 focus:bg-gray-100 focus:outline-none ${
                  activeShape === value ? 'font-semibold text-construction-800' : 'text-gray-900'}`}>
                {icon}
                <span>{label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
