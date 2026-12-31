/**
 * How much the sketch shows (Simplified Smart PIR), at the right of the toolbar: field or office mode.
 * Props: mode ('field' | 'office'), onMode(mode).
 */
export default function ModeSwitch({ mode, onMode }) {
  return (
    <div role="group" aria-label="Mode" className="inline-flex shrink-0 overflow-hidden rounded-md border border-gray-300">
      {[['field', 'Field', 'Classification, sizes, bundles and covers'],
        ['office', 'Office', 'Everything: assessability, the property line, overrides and added flags to confirm']].map(([value, label, title]) => (
          <button key={value} type="button" aria-pressed={mode === value} title={title} onClick={() => onMode(value)}
            className={`px-2.5 py-1.5 text-sm font-medium ${mode === value ? 'bg-construction-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
            {label}
          </button>
      ))}
    </div>
  )
}
