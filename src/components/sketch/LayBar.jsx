import { LINE_BUTTON, TOOL_LINE } from './toolStyles'

/**
 * The toolbar's second line while a row is dragged or an area is drawn (Slice Bulk Measurement B): what to do and, for an
 * area, its corners so far with Undo and Finish (as Enter does); Cancel, as Esc.
 * Props: tool ('row' | 'area'), count (corners placed), onUndo, onFinish, onCancel.
 */
export default function LayBar({ tool, count = 0, onUndo, onFinish, onCancel }) {
  return (
    <div data-testid="lay-bar" className={`${TOOL_LINE} border-sky-200 bg-sky-50`}>
      <span>
        {tool === 'row' ? "Drag along the row, from its first flag's corner to its end. It starts on a nearby flag's edge; hold Shift to place it freely."
          : count < 3 ? "Click the area's corners in order. Nearly level sides are drawn level; hold Shift to place a corner freely."
            : 'Enter, a double-click or a click on the first corner finishes.'}
      </span>
      <span className="flex-1" />
      {tool === 'area' && (
        <>
          <button type="button" onClick={onUndo} disabled={count === 0} className={`btn-secondary ${LINE_BUTTON}`}>Undo</button>
          <button type="button" onClick={onFinish} disabled={count < 3} className={`btn-primary ${LINE_BUTTON}`}>Finish area</button>
        </>
      )}
      <button type="button" onClick={onCancel} className={`btn-secondary ${LINE_BUTTON}`}>Cancel</button>
    </div>
  )
}
