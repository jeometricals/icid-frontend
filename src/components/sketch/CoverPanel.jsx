import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { deleteFeature, updateFeature } from '../../services/api'
import { coverEffect, coverSize, newCoverValues } from '../../lib/covers'
import { featureTypeLabel } from '../../data/flagEnums'
import ConfirmDialog from '../ConfirmDialog'
import { CoverSizeFields } from './CoverPopover'

const text = (value) => (value === null || value === undefined ? '' : String(Number(Number(value).toFixed(4))))

/**
 * A selected cover's panel (Simplified Smart PIR): the flag it is on, its size, what comes off the flag for it, Save and
 * Delete (asked first). Drawn as another shape than a circle or a rectangle, its size isn't edited here. A reader, or
 * anyone while its flag is claimed by an approved IDR, only reads it.
 * Props: feature, flag (the one it comes off, or null), writer, onSaved(feature), onDeleted(feature).
 */
export default function CoverPanel({ feature, flag, writer, onSaved, onDeleted }) {
  const dims = feature.dimensions ?? {}
  const [typed, setTyped] = useState({
    shape: feature.shape === 'rectangle' ? 'rectangle' : 'circle',
    diameter: feature.shape === 'circle' ? text(dims.r * 2) : '', length: text(dims.L), width: text(dims.W),
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [confirming, setConfirming] = useState(null)
  const { size, problem } = coverSize(typed)
  const sized = [null, undefined, 'circle', 'rectangle'].includes(feature.shape)
  const claimed = Boolean(flag?.claimed_by_idr_id)
  const editable = writer && !claimed

  const save = async () => {
    const { area_impact, flag_id, shape, dimensions } = newCoverValues(feature.feature_type, { x: 0, y: 0 }, flag, size)
    setBusy(true)
    setError(null)
    try {
      onSaved(await updateFeature(feature.feature_id, { area_impact, flag_id, shape, dimensions }))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await deleteFeature(feature.feature_id)
    } catch (err) {
      setConfirming({ error: err.message })
      setBusy(false)
      return
    }
    setConfirming(null)
    onDeleted(feature)
  }

  return (
    <div className="space-y-3 text-sm" data-testid="cover-panel">
      <h3 className="text-base font-semibold text-gray-900">
        {featureTypeLabel(feature.feature_type)}{flag ? ` on flag #${flag.display_order}` : ''}
      </h3>
      {claimed && <p className="text-gray-700">Its flag is claimed by an approved IDR, so it can't change.</p>}
      {sized && <CoverSizeFields value={typed} onChange={setTyped} disabled={!editable || busy} />}
      <p className="text-gray-700" data-testid="cover-effect">{problem ?? coverEffect(flag, size)}</p>
      {error && <p role="alert" className="text-red-600">Couldn't save the cover: {error}</p>}
      {editable && (
        <div className="flex items-center gap-3">
          {sized && <button type="button" onClick={save} disabled={busy || Boolean(problem)} className="btn-primary text-sm">{busy ? 'Saving...' : 'Save'}</button>}
          <button type="button" onClick={() => setConfirming({ error: null })} disabled={busy}
            className="inline-flex items-center gap-1 font-medium text-red-700 hover:underline">
            <Trash2 className="h-4 w-4" />Delete cover
          </button>
        </div>
      )}
      {confirming && (
        <ConfirmDialog title="Delete this cover?" message="It is removed from the sketch, and anything it took off its flag is given back."
          confirmLabel="Delete cover" cancelLabel="Keep it" onConfirm={remove} onCancel={() => setConfirming(null)}
          busy={busy} error={confirming.error} />
      )}
    </div>
  )
}
