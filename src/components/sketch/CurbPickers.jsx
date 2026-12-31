import { SEGMENT_TYPES } from '../../data/flagEnums'
import { contractItemLabel } from '../../lib/segmentItems'

/**
 * A curb's type and pay item (the project's LF items; none to leave it unmapped).
 * Props: type, onType, payItemId, onPayItem, lfItems, disabled, compact (on the toolbar's second line, not in a dropdown).
 */
export default function CurbPickers({ type, onType, payItemId, onPayItem, lfItems, disabled = false, compact = false }) {
  const select = `rounded-md border border-gray-300 bg-white px-2 text-sm text-gray-700 disabled:opacity-50 ${
    compact ? 'min-w-0 max-w-[14rem] py-0.5' : 'w-full py-1.5'}`
  return (
    <>
      <select aria-label="Curb type" value={type} onChange={(e) => onType(e.target.value)} disabled={disabled} className={select}>
        {SEGMENT_TYPES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <select aria-label="Curb pay item" value={payItemId ?? ''} onChange={(e) => onPayItem(e.target.value || null)}
        disabled={disabled} className={select}>
        <option value="">No pay item</option>
        {lfItems.map(item => <option key={item.contract_item_id} value={item.contract_item_id}>{contractItemLabel(item)}</option>)}
      </select>
    </>
  )
}
