import { useState } from 'react'
import Modal from '../Modal'
import { describePatch } from '../../lib/flagTemplates'

// The longest name a template takes (the backend's)
export const MAX_NAME = 80

/**
 * Saving a flag as a template, or changing one (Slice Bulk Measurement B): its name, what it writes, and, for a new one,
 * whether it is the person's own or shared with the project (canShare: an OE, an RE or an admin). Changing one keeps what it
 * writes unless "Replace it with flag #7's" is ticked, offered while one flag is selected.
 * Props: template (the one being changed, or null for a new one), patch (what the selected flag would save, or null),
 * flagNumber (that flag's), canShare, projectId, busy, error, onSave({scope?, name, patch?}), onClose.
 */
export default function TemplateModal({ template = null, patch = null, flagNumber = null, canShare = false, projectId, busy, error, onSave, onClose }) {
  const [name, setName] = useState(template?.name ?? '')
  const [scope, setScope] = useState('user')
  const [replace, setReplace] = useState(false)
  const written = template && !replace ? template.patch : patch
  const typed = name.trim()

  const submit = (e) => {
    e.preventDefault()
    if (!typed || busy) return
    if (template) onSave({ name: typed, ...(replace ? { patch } : {}) })
    else onSave({ scope, name: typed, patch })
  }

  return (
    <Modal
      title={template ? 'Edit template' : 'Save as template'}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">Cancel</button>
          <button type="submit" form="template-form" disabled={busy || !typed} className="btn-primary">{busy ? 'Saving...' : 'Save'}</button>
        </>
      }
    >
      <form id="template-form" onSubmit={submit} className="space-y-4 text-sm text-gray-800">
        <label className="block">
          <span className="font-medium">Name</span>
          <input type="text" autoFocus maxLength={MAX_NAME} value={name} disabled={busy} onChange={(e) => setName(e.target.value)}
            className="input-field mt-1 w-full" />
        </label>
        <p data-testid="template-writes"><span className="font-medium">Writes:</span> {describePatch(written)}</p>
        {template && patch && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={replace} disabled={busy} onChange={(e) => setReplace(e.target.checked)} />
            Replace it with flag #{flagNumber}'s
          </label>
        )}
        {!template && canShare && (
          <fieldset className="space-y-1">
            <legend className="font-medium">Who can use it</legend>
            {[['user', 'Only me, on every project'], ['project', `Everyone on ${projectId}`]].map(([value, label]) => (
              <label key={value} className="flex items-center gap-2">
                <input type="radio" name="template-scope" value={value} checked={scope === value} disabled={busy} onChange={() => setScope(value)} />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </form>
    </Modal>
  )
}
