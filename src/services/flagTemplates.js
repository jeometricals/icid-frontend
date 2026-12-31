import { apiFetch } from './apiClient'

// Saved flag templates (Slice Bulk Measurement B): what a person saves to apply to flags. A template is {template_id,
// scope ('user': personal, the same on every project; 'project': shared with one), project_id, name, patch (some of a
// flag's fields), created_by, created_by_name, created_at, updated_at, can_edit}. The three built-in ones are
// data/flagTemplates.js's. Applying one is updateFlags with its patch; changing or deleting one changes no flag.

/** The templates the signed-in user can apply on a project: their own, then the project's shared ones, each by name. */
export async function listFlagTemplates(projectId) {
  const json = await apiFetch(`/v1/projects/${projectId}/flag-templates`)
  return json.data
}

/**
 * Saves a template and returns it: {scope, name, patch}. 'user' for anyone on the project, 'project' for an OE, an RE or
 * an admin (403 otherwise); never a demo user. 409 when the name is taken in that scope, 400 for a patch that can't be one.
 */
export async function createFlagTemplate(projectId, data) {
  const json = await apiFetch(`/v1/projects/${projectId}/flag-templates`, { method: 'POST', body: data })
  return json.data
}

/** Renames a template and/or replaces its patch ({name?, patch?}) and returns it. A personal one its owner's only. */
export async function updateFlagTemplate(templateId, data) {
  const json = await apiFetch(`/v1/flag-templates/${templateId}`, { method: 'PATCH', body: data })
  return json.data
}

/** Deletes a template; the flags it was applied to stay as they are. */
export async function deleteFlagTemplate(templateId) {
  await apiFetch(`/v1/flag-templates/${templateId}`, { method: 'DELETE' })
}
