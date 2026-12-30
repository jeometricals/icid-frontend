import { useState } from 'react'
import { updateFlag } from '../../services/api'
import { nonAssessableReasonLabel } from '../../data/flagEnums'

/** What the property line makes of a flag, in words: a preview only, which no bill reads. */
export function stripShareText(share) {
  if (share === null) return 'Property line: not computed (this page has no sidewalk strip).'
  return `Property line: ${Math.round(share * 100)}% of it lies inside the sidewalk strip (a preview: it changes no bill).`
}

/**
 * Whether a flag is assessed to the owner, in office mode (Simplified Smart PIR): the value that counts and where it comes
 * from, how much of the flag lies inside the page's sidewalk strip, and, for an OE, an RE or an admin, the override: the
 * other value with a reason, or "Clear override", which puts back what it replaced.
 * Props: flag, stripShare (0 to 1, or null without a strip), canOverride, onSaved(flag).
 */
export default function OverrideSection({ flag, stripShare, canOverride, onSaved }) {
  const [reason, setReason] = useState(null) // the reason being typed; null while no override is being made
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const overridden = flag.is_assessable_override !== null && flag.is_assessable_override !== undefined
  const assessable = flag.surveyed_is_assessable

  const save = async (body) => {
    setBusy(true)
    setError(null)
    try {
      onSaved(await updateFlag(flag.id, body))
      setReason(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Assessability" className="space-y-1.5 rounded-md border border-gray-200 bg-gray-50 p-3">
      <p className="font-medium text-gray-900">
        {assessable ? 'Assessable' : `Not assessable${flag.surveyed_non_assessable_reason ? ` (${nonAssessableReasonLabel(flag.surveyed_non_assessable_reason)})` : ''}`}
      </p>
      {overridden && (
        <p className="text-gray-700">
          Overridden{flag.is_assessable_override_by_name ? ` by ${flag.is_assessable_override_by_name}` : ''}: {flag.is_assessable_override_reason}
        </p>
      )}
      <p className="text-xs text-gray-600" data-testid="strip-share">{stripShareText(stripShare)}</p>
      {error && <p role="alert" className="text-red-600">Couldn't save the override: {error}</p>}
      {canOverride && reason === null && (
        <button type="button" disabled={busy} className="font-medium text-construction-700 underline disabled:text-gray-400"
          onClick={() => (overridden ? save({ is_assessable_override: null }) : setReason(''))}>
          {overridden ? 'Clear override' : `Override: make it ${assessable ? 'not assessable' : 'assessable'}`}
        </button>
      )}
      {canOverride && reason !== null && (
        <div className="space-y-2">
          <label className="block text-xs text-gray-600">Why is it {assessable ? 'not assessable' : 'assessable'}?
            <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="input-field mt-1 w-full" />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy || reason.trim() === ''} className="btn-primary px-2 py-1 text-sm"
              onClick={() => save({ is_assessable_override: !assessable, is_assessable_override_reason: reason.trim() })}>
              {busy ? 'Saving...' : 'Save override'}
            </button>
            <button type="button" disabled={busy} onClick={() => setReason(null)} className="btn-secondary px-2 py-1 text-sm">Cancel</button>
          </div>
        </div>
      )}
    </section>
  )
}
