import { useEffect, useRef, useState } from 'react'
import { ChevronDown, LayoutTemplate } from 'lucide-react'
import { BUILTIN_FLAG_TEMPLATES, TEMPLATE_CONFIRM_OVER } from '../../data/flagTemplates'

export const TEMPLATE_NO_SELECTION = 'Select one or more flags to apply a template.'

const TOOL_BUTTON = 'inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm '
  + 'font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed'

/**
 * The sketch toolbar's selection controls (Slice Bulk Measurement A): the selection count ("5 flags selected (3 on this
 * page)") with Clear, and "Apply template ▾", a menu of the built-in templates (off with nothing selected). Picking one
 * applies it at once to up to TEMPLATE_CONFIRM_OVER flags; past that it asks inline first ("Apply X to N flags?").
 * While applying it shows "Updating 3 of 7…".
 * Props: count (flags selected), countText, disabled (a reader, or a drawing mode), progress ({done, total} or null
 * while nothing is being applied), onApply(template), onClear.
 */
export default function TemplateMenu({ count, countText, disabled = false, progress = null, onApply, onClear }) {
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(null) // the template waiting for "Apply"
  const box = useRef(null)
  const busy = progress !== null
  const off = disabled || busy || count === 0

  // A click outside closes the menu
  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  // The selection changed under a pending confirmation: it no longer asks about the right count
  useEffect(() => { setConfirming(null) }, [count])

  const pick = (template) => {
    setOpen(false)
    if (count > TEMPLATE_CONFIRM_OVER) setConfirming(template)
    else onApply(template)
  }

  return (
    <div ref={box} className="relative inline-flex shrink-0 items-center gap-2" data-testid="template-menu">
      {count > 0 && (
        <span className="whitespace-nowrap text-sm text-gray-700" data-testid="selection-count">{countText}</span>
      )}
      <span title={count === 0 ? TEMPLATE_NO_SELECTION : undefined} className="inline-flex">
        <button type="button" disabled={off} aria-haspopup="menu" aria-expanded={open}
          title={count === 0 ? TEMPLATE_NO_SELECTION : undefined}
          onClick={() => setOpen(current => !current)} className={TOOL_BUTTON}>
          <LayoutTemplate className="h-4 w-4 text-sky-600" />
          <span className="whitespace-nowrap">Apply template</span>
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </span>
      {count > 0 && (
        <button type="button" onClick={onClear} disabled={busy} className={TOOL_BUTTON}>Clear</button>
      )}
      {busy && (
        <span role="status" className="whitespace-nowrap text-sm text-gray-600">
          Updating {Math.min(progress.done + 1, progress.total)} of {progress.total}…
        </span>
      )}
      {confirming && !busy && (
        <span role="group" aria-label="Confirm template" className="inline-flex items-center gap-2 whitespace-nowrap text-sm text-gray-800">
          Apply {confirming.name} to {count} flags?
          <button type="button" className="btn-primary px-2 py-1 text-sm"
            onClick={() => { const template = confirming; setConfirming(null); onApply(template) }}>Apply</button>
          <button type="button" className="btn-secondary px-2 py-1 text-sm" onClick={() => setConfirming(null)}>Cancel</button>
        </span>
      )}
      {open && (
        <ul role="menu" aria-label="Flag templates"
          className="fixed z-30 mt-1 w-72 rounded-md border border-gray-200 bg-white py-1 shadow-lg"
          style={{ top: (box.current?.getBoundingClientRect().bottom ?? 0), left: (box.current?.getBoundingClientRect().left ?? 0) }}>
          {BUILTIN_FLAG_TEMPLATES.map(template => (
            <li key={template.id} role="none">
              <button type="button" role="menuitem" onClick={() => pick(template)}
                className="block w-full px-3 py-2 text-left hover:bg-gray-50">
                <span className="block text-sm font-medium text-gray-900">{template.name}</span>
                <span className="block text-xs text-gray-500">{template.description}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
