import { classificationLabel } from '../../lib/classification'

/**
 * The flags inspectors added in the field that wait for an OE, an RE or an admin (Simplified Smart PIR; office mode): each
 * with its page, Show and Confirm. Nothing is rendered when none waits.
 * Props: rows ([{flag, pageNumber}]), canConfirm, busyId (the flag being confirmed, or null), onShow(flag, pageNumber),
 * onConfirm(flag).
 */
export default function AddedFlagsQueue({ rows, canConfirm, busyId = null, onShow, onConfirm }) {
  if (rows.length === 0) return null
  return (
    <section aria-label="Added flags to confirm" className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-gray-900">
      <p className="font-medium">
        {rows.length} added flag{rows.length === 1 ? '' : 's'} to confirm. {rows.length === 1 ? "It doesn't" : "They don't"} bill until then.
      </p>
      <ul className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
        {rows.map(({ flag, pageNumber }) => (
          <li key={flag.id} className="inline-flex items-center gap-2">
            <span>#{flag.display_order} {classificationLabel(flag)}{pageNumber ? `, page ${pageNumber}` : ''}</span>
            <button type="button" onClick={() => onShow(flag, pageNumber)} aria-label={`Show flag #${flag.display_order}`}
              className="font-medium text-construction-700 underline">Show</button>
            {canConfirm && (
              <button type="button" onClick={() => onConfirm(flag)} disabled={busyId !== null} aria-label={`Confirm flag #${flag.display_order}`}
                className="font-medium text-construction-700 underline disabled:text-gray-400">
                {busyId === flag.id ? 'Confirming...' : 'Confirm'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
