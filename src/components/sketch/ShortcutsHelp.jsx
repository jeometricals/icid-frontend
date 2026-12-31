import { SKETCH_SHORTCUTS } from '../../data/sketchShortcuts'
import useDropdown from './useDropdown'

/**
 * The sketch toolbar's "?" button and the list of keys and clicks it opens (data/sketchShortcuts.js), by section. The
 * button again, "?" (the workspace's key), Esc or a click outside closes it.
 * Props: open, onOpen(open).
 */
export default function ShortcutsHelp({ open, onOpen }) {
  const { box, trigger } = useDropdown(open, () => onOpen(false))
  return (
    <div ref={box} className="relative inline-flex">
      <button ref={trigger} type="button" aria-label="Keyboard shortcuts" aria-expanded={open} title="Keyboard shortcuts (?)"
        onClick={() => onOpen(!open)}
        className="h-[34px] w-[34px] rounded-md border border-gray-300 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50">
        ?
      </button>
      {open && (
        <div role="region" aria-label="Shortcuts" data-testid="shortcuts-panel"
          className="absolute right-0 top-full z-30 mt-1 grid max-h-[75vh] w-[34rem] max-w-[90vw] gap-x-6 gap-y-3 overflow-y-auto rounded-md border border-gray-200 bg-white p-4 shadow-lg sm:grid-cols-2">
          {SKETCH_SHORTCUTS.map(({ title, rows }) => (
            <section key={title}>
              <h3 className="mb-1 text-sm font-semibold text-gray-900">{title}</h3>
              <dl className="space-y-1">
                {rows.map(([keys, does]) => (
                  <div key={keys} className="flex items-baseline gap-2 text-sm">
                    <dt className="shrink-0 rounded border border-gray-300 bg-gray-50 px-1.5 text-xs text-gray-800">{keys}</dt>
                    <dd className="text-gray-700">{does}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
