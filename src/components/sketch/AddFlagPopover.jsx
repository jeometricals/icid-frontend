import ClassificationPicker from './ClassificationPicker'
import SketchPopover from './SketchPopover'

/**
 * What a flag being added in the field is (Simplified Smart PIR): picking a classification adds it, 5 x 5 ft, where the
 * page was clicked.
 * Props: at ({x, y} in the window), needsConfirming (an inspector's: it says so), busy, onPick(classification), onClose.
 */
export default function AddFlagPopover({ at, needsConfirming, busy, onPick, onClose }) {
  return (
    <SketchPopover at={at} title="Add a flag here" onClose={onClose}>
      <ClassificationPicker value={null} onPick={onPick} disabled={busy} name="added-classification" />
      <p className="text-xs text-gray-600">
        5 × 5 ft to start.{needsConfirming ? " It doesn't bill until an OE or an RE confirms it." : ''}
      </p>
      <button type="button" onClick={onClose} disabled={busy} className="btn-secondary text-sm">Cancel</button>
    </SketchPopover>
  )
}
