/**
 * The line under the toolbar while a bundle's outline is drawn (Phase 2b): what to do, the corners so far and the area
 * they enclose, Undo, Finish (as Enter does) and Cancel (as Esc).
 * Props: count (corners placed), area (square feet, or null), onUndo, onFinish, onCancel.
 */
export default function OutlineBar({ count, area, onUndo, onFinish, onCancel }) {
  return (
    <div data-testid="outline-bar" className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-gray-800">
      {count > 0 && (
        <span className="font-medium tabular-nums">
          {count} corner{count === 1 ? '' : 's'}{area === null ? '' : ` · ${area.toFixed(2)} SF`}
        </span>
      )}
      <span>
        {count < 3 ? 'Click the outline\'s corners in order. Shift places one freely.'
          : 'Enter finishes. Shift-click a side to make it an arc; drag a handle to adjust.'}
      </span>
      <span className="flex-1" />
      <button type="button" onClick={onUndo} disabled={count === 0} className="btn-secondary px-2 py-1 text-sm">Undo</button>
      <button type="button" onClick={onFinish} disabled={count < 3} className="btn-primary px-2 py-1 text-sm">Finish outline</button>
      <button type="button" onClick={onCancel} className="btn-secondary px-2 py-1 text-sm">Cancel</button>
    </div>
  )
}
