import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { deleteFeature, updateFeature } from '../../services/api'
import ConfirmDialog from '../ConfirmDialog'
import { contractItemLabel } from '../../lib/segmentItems'
import { dwuArea, validDwuSide } from '../../lib/dwu'

const text = (value) => (value === null || value === undefined ? '' : String(Number(value)))
const sf = (value) => (value === null || value === undefined ? '—' : `${Number(value).toFixed(2)} SF`)

/**
 * A detectable warning unit's panel (pilot sweep #3 D'): its width and depth in feet (2 decimal places, above 0; the
 * template places 2' x 4'), its rotation in degrees, its pay item (the project's SF items; the backend gave it 4.13 DE
 * when it was placed), the area they come to (width x depth, which bills to the contractor), Save and Delete (asked
 * first). A DWU an approved IDR claimed says so. A reader sees it all disabled, without Delete.
 * Props: feature, sfItems, writer, onSaved(feature), onDeleted(feature).
 */
export default function DwuPanel({ feature, sfItems, writer, onSaved, onDeleted }) {
  const dims = feature.dimensions ?? {}
  const [draft, setDraft] = useState({
    width: text(dims.L), depth: text(dims.W), rotation: text(feature.rotation ?? 0), pay_item_id: feature.pay_item_id ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [confirming, setConfirming] = useState(null)
  const set = (key) => (e) => setDraft(current => ({ ...current, [key]: e.target.value }))
  const area = dwuArea(draft.width, draft.depth)
  const badSize = area === null
  const badRotation = draft.rotation.trim() === '' || !Number.isFinite(Number(draft.rotation))

  const changes = () => {
    const out = {}
    if (!badSize && (Number(draft.width) !== Number(dims.L) || Number(draft.depth) !== Number(dims.W))) {
      out.shape = 'rectangle'
      out.dimensions = { L: Number(draft.width), W: Number(draft.depth) }
    }
    if (!badRotation && Number(draft.rotation) !== Number(feature.rotation ?? 0)) out.rotation = Number(draft.rotation)
    if ((draft.pay_item_id || null) !== (feature.pay_item_id ?? null)) out.pay_item_id = draft.pay_item_id || null
    return out
  }

  const save = async () => {
    const data = changes()
    if (Object.keys(data).length === 0) return
    setBusy(true)
    setError(null)
    try {
      onSaved(await updateFeature(feature.feature_id, data))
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

  const disabled = !writer || busy
  return (
    <div className="space-y-3" data-testid="dwu-panel">
      <h3 className="text-base font-semibold text-gray-900">Detectable warning unit</h3>
      {feature.claimed_by_idr_id && (
        <p className="rounded-md bg-gray-50 px-2 py-1.5 text-sm text-gray-700">
          Billed by an approved IDR{feature.constructed_on ? ` (constructed ${feature.constructed_on})` : ''}.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm text-gray-700">Width (ft)
          <input type="number" min="0.01" step="0.01" value={draft.width} onChange={set('width')} disabled={disabled}
            className="input-field mt-1 w-full" />
        </label>
        <label className="block text-sm text-gray-700">Depth (ft)
          <input type="number" min="0.01" step="0.01" value={draft.depth} onChange={set('depth')} disabled={disabled}
            className="input-field mt-1 w-full" />
        </label>
      </div>
      <label className="block text-sm text-gray-700">Rotation (degrees)
        <input type="number" step="1" value={draft.rotation} onChange={set('rotation')} disabled={disabled}
          className="input-field mt-1 w-full" />
      </label>
      <label className="block text-sm text-gray-700">Pay item
        <select value={draft.pay_item_id} onChange={set('pay_item_id')} disabled={disabled} className="input-field mt-1 w-full">
          <option value="">No pay item</option>
          {sfItems.map(item => <option key={item.contract_item_id} value={item.contract_item_id}>{contractItemLabel(item)}</option>)}
        </select>
      </label>
      <p className="text-sm text-gray-700" data-testid="dwu-area">
        Area: <span className="font-medium tabular-nums">{sf(badSize ? null : area)}</span>
        <span className="text-gray-500"> · billed to the contractor, never assessed</span>
      </p>
      {badSize && <p className="text-sm text-gray-700">Width and depth are above 0, to 2 decimal places.</p>}
      {error && <p role="alert" className="text-sm text-red-600">Couldn't save the DWU: {error}</p>}
      {writer && (
        <div className="flex items-center gap-2">
          <button type="button" onClick={save} disabled={busy || badSize || badRotation || Object.keys(changes()).length === 0}
            className="btn-primary text-sm">{busy ? 'Saving...' : 'Save'}</button>
          <button type="button" onClick={() => setConfirming({ error: null })} disabled={busy}
            className="inline-flex items-center gap-1 text-sm font-medium text-red-700 hover:underline">
            <Trash2 className="h-4 w-4" />Delete DWU
          </button>
        </div>
      )}
      {confirming && (
        <ConfirmDialog title="Delete this DWU?" message="It is removed from the sketch and from what IDRs bill. Place a new one to replace it."
          confirmLabel="Delete DWU" cancelLabel="Keep it" onConfirm={remove} onCancel={() => setConfirming(null)}
          busy={busy} error={confirming.error} />
      )}
    </div>
  )
}
