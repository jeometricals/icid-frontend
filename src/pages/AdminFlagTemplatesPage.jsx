/**
 * One project's shared flag templates (route param :projectId), at /admin/projects/:projectId/templates (Slice Bulk
 * Measurement B). Admins only: a table (name, what it writes, who saved it, when it last changed) by name, with Rename and
 * Delete on each row; Delete is confirmed first. A template is saved, and what it writes changed, in the sketch workspace,
 * from a flag; the project's OEs and REs can rename and delete them there too. Personal templates aren't listed: they are
 * their owner's. Anyone who isn't an admin is told so instead.
 */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { deleteFlagTemplate, listFlagTemplates, updateFlagTemplate } from '../services/api'
import { describePatch } from '../lib/flagTemplates'
import { isAdmin } from '../lib/reviewRoles'
import { shortDate } from '../lib/shortDate'
import ConfirmDialog from '../components/ConfirmDialog'
import TemplateModal from '../components/sketch/TemplateModal'

const HEADINGS = ['Name', 'Writes', 'Saved by', 'Last changed', 'Actions']

export default function AdminFlagTemplatesPage() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const admin = isAdmin(user)

  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [attempt, setAttempt] = useState(0) // bump to retry
  const [renaming, setRenaming] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState(null) // why the open dialog's action failed

  useEffect(() => {
    if (!admin) return undefined
    let ignore = false
    setLoading(true)
    setLoadError(null)
    listFlagTemplates(projectId)
      .then(found => { if (!ignore) setTemplates(found.filter(({ scope }) => scope === 'project')) })
      .catch(err => { if (!ignore) setLoadError(err.message) })
      .finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [admin, projectId, attempt])

  // Runs the open dialog's action; a refusal stays in the dialog as the backend worded it
  const run = async (action, after) => {
    setBusy(true)
    setActionError(null)
    try {
      after(await action())
    } catch (err) {
      setActionError(err.message)
    }
    setBusy(false)
  }
  const rename = ({ name }) => run(() => updateFlagTemplate(renaming.template_id, { name }), (saved) => {
    setTemplates(current => current.map(template => (template.template_id === saved.template_id ? saved : template))
      .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())))
    setRenaming(null)
  })
  const remove = () => run(() => deleteFlagTemplate(deleting.template_id), () => {
    setTemplates(current => current.filter(template => template.template_id !== deleting.template_id))
    setDeleting(null)
  })
  const open = (show, template) => { setActionError(null); show(template) }

  return (
    <div className="flex-1 bg-gray-50">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <button onClick={() => navigate('/admin/projects')}
          className="flex items-center space-x-2 text-construction-700 hover:text-construction-800 mb-6">
          <ArrowLeft className="h-5 w-5" />
          <span className="font-medium">Back to All Projects (Admin)</span>
        </button>

        {!admin ? (
          <div className="bg-white rounded-lg shadow-sm p-6 text-center text-gray-600">Only an admin can manage flag templates.</div>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-gray-900">Flag Templates — {projectId}</h2>
            <p className="mt-1 mb-6 text-sm text-gray-600">
              Shared with everyone on the project. Save new ones, or change what one writes, from a flag in a PIR&apos;s sketch.
            </p>
            {loading ? (
              <div className="flex justify-center py-12">
                <div role="status" className="animate-spin rounded-full h-12 w-12 border-b-2 border-construction-600"></div>
              </div>
            ) : loadError ? (
              <div className="bg-white rounded-lg shadow-sm p-6 text-center">
                <p className="text-red-600 mb-4">Couldn&apos;t load the templates: {loadError}</p>
                <button onClick={() => setAttempt(a => a + 1)} className="btn-primary">Retry</button>
              </div>
            ) : templates.length === 0 ? (
              <div className="bg-white rounded-lg shadow-sm p-6 text-center text-gray-600">No shared templates on this project yet.</div>
            ) : (
              <div className="bg-white rounded-lg shadow-sm overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      {HEADINGS.map(heading => (
                        <th key={heading} scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {templates.map(template => (
                      <tr key={template.template_id}>
                        <td className="px-6 py-4 text-sm font-medium text-gray-900">{template.name}</td>
                        <td className="px-6 py-4 text-sm text-gray-700">{describePatch(template.patch)}</td>
                        <td className="px-6 py-4 text-sm text-gray-600">{template.created_by_name}</td>
                        <td className="px-6 py-4 text-sm text-gray-600 whitespace-nowrap">{shortDate(template.updated_at)}</td>
                        <td className="px-6 py-4 text-sm">
                          <div className="flex gap-2">
                            <button type="button" className="btn-secondary" onClick={() => open(setRenaming, template)}>Rename</button>
                            <button type="button" className="btn-secondary text-red-600 hover:text-red-700" onClick={() => open(setDeleting, template)}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {renaming && (
          <TemplateModal template={renaming} projectId={projectId} busy={busy} error={actionError} onSave={rename}
            onClose={() => setRenaming(null)} />
        )}
        {deleting && (
          <ConfirmDialog
            title={`Delete the template ${deleting.name}?`}
            message={`Nobody on ${projectId} can apply it after this. Flags it was applied to stay as they are.`}
            confirmLabel="Delete"
            cancelLabel="Keep it"
            onConfirm={remove}
            onCancel={() => setDeleting(null)}
            busy={busy}
            error={actionError}
          />
        )}
      </main>
    </div>
  )
}
