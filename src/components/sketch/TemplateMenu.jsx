import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, LayoutTemplate, Pencil, Trash2 } from 'lucide-react'
import { BUILTIN_FLAG_TEMPLATES, TEMPLATE_CONFIRM_OVER } from '../../data/flagTemplates'

export const TEMPLATE_NO_SELECTION = 'Select one or more flags to apply a template.'
export const SAVE_ONE_FLAG = 'Select one flag to save it as a template.'
export const SAVE_QUADRANT = "A corner quadrant can't be a template."

const TOOL_BUTTON = 'inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm '
  + 'font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed'

/** Whose template it is: its owner's alone, or shared with the project. */
export function ScopeChip({ scope }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
      scope === 'project' ? 'bg-violet-100 text-violet-800' : 'bg-gray-100 text-gray-700'}`}>
      {scope === 'project' ? 'Project' : 'Personal'}
    </span>
  )
}

/**
 * The sketch toolbar's selection controls (Slices Bulk Measurement A and B): the selection count ("5 flags selected (3 on
 * this page)") with Clear, and "Apply template ▾" (off with nothing selected), a menu of the three built-in templates and,
 * under "My templates", the saved ones: the person's own and the project's shared ones, each with its scope and, for whoever
 * may change it, Edit and Delete; "Save selection as template…" closes it. Picking one applies it at once to up to
 * TEMPLATE_CONFIRM_OVER flags; past that it asks inline first ("Apply X to N flags?").
 * While it is open the keys are its own, wherever the focus is: 1, 2 and 3 pick the built-in ones, the arrows, Home and End
 * move, Esc closes it; the page's shortcuts wait.
 * Props: count (flags selected), countText, disabled (a drawing mode), busy (a template is being applied), open,
 * onOpen(open), saved (the templates as lib/flagTemplates.js asMenuTemplate gives them, or null while they are read),
 * savedError, saveProblem (why the selection can't be saved, or null), onApply(template), onSave(), onEdit(template),
 * onDelete(template), onClear.
 */
export default function TemplateMenu({
  count, countText, disabled = false, busy = false, open, onOpen, saved, savedError = null, saveProblem = null,
  onApply, onSave, onEdit, onDelete, onClear,
}) {
  const [confirming, setConfirming] = useState(null) // the template waiting for "Apply"
  const [place, setPlace] = useState({ top: 0, left: 8 })
  const box = useRef(null)
  const menu = useRef(null)
  const trigger = useRef(null)
  const off = disabled || busy || count === 0

  const pick = (template) => {
    onOpen(false)
    if (count > TEMPLATE_CONFIRM_OVER) setConfirming(template)
    else onApply(template)
  }

  // Under its button, which T opens it from wherever the toolbar is scrolled to: it is brought into view first
  useLayoutEffect(() => {
    if (!open) return
    trigger.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    const { bottom, left } = trigger.current.getBoundingClientRect()
    setPlace({ top: bottom, left: Math.max(8, Math.min(left, window.innerWidth - 336)) })
  }, [open])

  // A click outside closes the menu; it opens with the focus on its first item
  useEffect(() => {
    if (!open) return undefined
    menu.current?.querySelector('[role="menuitem"]')?.focus()
    const onDown = (e) => { if (!box.current?.contains(e.target)) onOpen(false) }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // Its keys, taken before the page's shortcuts see them
  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (/^[0-9[\]]$/.test(e.key)) {
        e.preventDefault()
        e.stopPropagation()
        const template = BUILTIN_FLAG_TEMPLATES[Number(e.key) - 1]
        if (template) pick(template)
        return
      }
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.stopPropagation()
        if (e.key === 'Escape') {
          e.preventDefault()
          trigger.current?.focus()
        }
        onOpen(false)
        return
      }
      const items = Array.from(menu.current.querySelectorAll('[role="menuitem"]:not(:disabled)'))
      const at = items.indexOf(document.activeElement)
      const moves = {
        ArrowDown: (at + 1) % items.length, ArrowUp: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1,
      }
      if (e.key in moves) {
        e.preventDefault()
        e.stopPropagation()
        items[moves[e.key]].focus()
      } else if (e.key === 'Delete') e.stopPropagation()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  })

  // The selection changed under a pending confirmation: it no longer asks about the right count
  useEffect(() => { setConfirming(null) }, [count])

  const row = (template, extra = null) => (
    <li key={template.id} role="none" className="flex items-center hover:bg-gray-50">
      <button type="button" role="menuitem" onClick={() => pick(template)}
        className="block min-w-0 flex-1 px-3 py-2 text-left focus:bg-gray-100 focus:outline-none">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-gray-900">{template.name}</span>
          {template.scope && <ScopeChip scope={template.scope} />}
        </span>
        <span className="block text-xs text-gray-500">{template.description}</span>
      </button>
      {extra}
    </li>
  )
  const act = (what, template) => { onOpen(false); what(template) }

  return (
    <div ref={box} className="relative inline-flex shrink-0 items-center gap-2" data-testid="template-menu">
      {count > 0 && (
        <span className="whitespace-nowrap text-sm text-gray-700" data-testid="selection-count">{countText}</span>
      )}
      <span title={count === 0 ? TEMPLATE_NO_SELECTION : 'Apply a template to the selected flags (T)'} className="inline-flex">
        <button ref={trigger} type="button" disabled={off} aria-haspopup="menu" aria-expanded={open}
          title={count === 0 ? TEMPLATE_NO_SELECTION : undefined}
          onClick={() => onOpen(!open)} className={TOOL_BUTTON}>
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
          Updating {count} flag{count === 1 ? '' : 's'}…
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
        <ul ref={menu} role="menu" aria-label="Flag templates"
          className="fixed z-30 mt-1 max-h-[70vh] w-80 overflow-y-auto rounded-md border border-gray-200 bg-white py-1 shadow-lg"
          style={place}>
          {BUILTIN_FLAG_TEMPLATES.map((template, index) => row(template,
            <kbd aria-hidden="true" className="mr-3 rounded border border-gray-300 px-1.5 text-xs text-gray-500">{index + 1}</kbd>))}
          <li role="none" className="mt-1 border-t border-gray-100 px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
            My templates
          </li>
          {savedError ? (
            <li role="none" className="px-3 py-1 text-sm text-red-600">Couldn't load them: {savedError}</li>
          ) : saved === null ? (
            <li role="none" className="px-3 py-1 text-sm text-gray-500">Loading…</li>
          ) : saved.length === 0 ? (
            <li role="none" className="px-3 py-1 text-sm text-gray-500">None saved yet.</li>
          ) : saved.map(template => row(template, template.can_edit && (
            <span className="mr-2 flex shrink-0 gap-1">
              <button type="button" role="menuitem" aria-label={`Edit ${template.name}`} title="Edit" onClick={() => act(onEdit, template)}
                className="rounded p-1.5 text-gray-500 hover:bg-gray-200 focus:bg-gray-200 focus:outline-none"><Pencil className="h-4 w-4" /></button>
              <button type="button" role="menuitem" aria-label={`Delete ${template.name}`} title="Delete" onClick={() => act(onDelete, template)}
                className="rounded p-1.5 text-gray-500 hover:bg-red-100 focus:bg-red-100 focus:outline-none"><Trash2 className="h-4 w-4" /></button>
            </span>
          )))}
          <li role="none" className="mt-1 border-t border-gray-100 pt-1">
            <button type="button" role="menuitem" disabled={saveProblem !== null} title={saveProblem ?? undefined}
              onClick={() => act(onSave)}
              className="block w-full px-3 py-2 text-left text-sm font-medium text-construction-700 hover:bg-gray-50 focus:bg-gray-100 focus:outline-none disabled:text-gray-400">
              Save selection as template…
              {saveProblem && <span className="block text-xs font-normal text-gray-500">{saveProblem}</span>}
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}
