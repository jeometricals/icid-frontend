import { CLASSIFICATIONS } from '../../lib/classification'

/**
 * The classification picker (Simplified Smart PIR): one chip per classification in its sketch colour (constructed 4",
 * constructed 7", existing, tree), the picked one ringed. A chip that can't be picked is off, its reason in its tooltip.
 * Props: value (the picked one, or null), onPick(value), disabled, barred ({value: reason}), name (the radio group's).
 */
export default function ClassificationPicker({ value, onPick, disabled = false, barred = {}, name = 'flag-classification' }) {
  return (
    <div role="radiogroup" aria-label="Classification" className="grid grid-cols-2 gap-2">
      {CLASSIFICATIONS.map(entry => {
        const picked = entry.value === value
        const reason = !picked && barred[entry.value]
        return (
          <label key={entry.value} title={reason || undefined}
            className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-sm font-medium ${
              picked ? 'border-gray-900 ring-1 ring-gray-900' : 'border-gray-300'} ${
              disabled || reason ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-gray-50'} text-gray-900`}>
            <input type="radio" name={name} value={entry.value} checked={picked} disabled={disabled || Boolean(reason)}
              onChange={() => onPick(entry.value)} className="sr-only" />
            <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-sm border-2"
              style={{ backgroundColor: entry.background, borderColor: entry.color }} />
            <span>{entry.label}</span>
          </label>
        )
      })}
    </div>
  )
}
