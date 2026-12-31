/**
 * The line under the toolbar while a row is dragged or an area is drawn (Slice Bulk Measurement B): what to do and, for an
 * area, its corners so far with Undo and Finish (as Enter does); Cancel, as Esc.
 * Props: tool ('row' | 'area'), count (corners placed), onUndo, onFinish, onCancel.
 */
export default function LayBar({ tool, count = 0, onUndo, onFinish, onCancel }) {
  return (
    <div data-testid="lay-bar" className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-gray-800">
      <span>
        {tool === 'row' ? "Drag along the row, from its first flag's corner to its end. It starts on a nearby flag's edge; hold Shift to place it freely."
          : count < 3 ? "Click the area's corners in order. Nearly level sides are drawn level; hold Shift to place a corner freely."
            : 'Enter, a double-click or a click on the first corner finishes.'}
      </span>
      <span className="flex-1" />
      {tool === 'area' && (
        <>
          <button type="button" onClick={onUndo} disabled={count === 0} className="btn-secondary px-2 py-1 text-sm">Undo</button>
          <button type="button" onClick={onFinish} disabled={count < 3} className="btn-primary px-2 py-1 text-sm">Finish area</button>
        </>
      )}
      <button type="button" onClick={onCancel} className="btn-secondary px-2 py-1 text-sm">Cancel</button>
    </div>
  )
}
