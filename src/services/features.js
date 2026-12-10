import { apiFetch } from './apiClient'

// A PIR page's features: point obstructions and sized features (hydrants, tree pits, cellar doors, ...). A feature is
// {feature_id, pir_page_id, pir_id, property_id, project_id, flag_id, feature_type, area_impact ('marker_only',
// 'subtract' or 'sits_on_top'), sketch_x, sketch_y, rotation, shape (or null; a flag's shapes or 'circle'),
// dimensions, label, pay_item_id, computed_quantity, reported_quantity, quantity, created_at, updated_at,
// created_by, deleted_at, deleted_by, claimed_by_idr_id, constructed_on}. sketch_x / sketch_y are in the page's native,
// unrotated pixels. Reading is for anyone on the project; writing for its members and admins, never a demo user.
// A detectable warning unit (DWU, pilot sweep #3 D') is a detectable_warning feature: it bills to the contractor under
// its pay item (4.13 DE, which the backend gives one sent without a pay_item_id) and is claimed by the IDR that
// approves it (claimed_by_idr_id, constructed_on).

/**
 * Lists a PIR's live features on its live pages, by page and then in the order they were drawn. The backend
 * answers 403 for a user who isn't on the project and 404 for an unknown PIR.
 */
export async function listPirFeatures(pirId) {
  const json = await apiFetch(`/v1/pirs/${pirId}/features`)
  return json.data
}

/**
 * Draws a feature on a page: {feature_type, area_impact, sketch_x, sketch_y, rotation, shape, dimensions, label,
 * pay_item_id, flag_id}. A detectable warning sent without pay_item_id takes 4.13 DE when the project has one in SF.
 * Returns the feature, its area worked out from its shape. The backend answers 400 for a pay item of another project,
 * and 422 for values that break a rule (a DWU's width or depth past 2 decimal places, or its pay item not in SF).
 */
export async function createFeature(pirPageId, data) {
  const json = await apiFetch(`/v1/pir-pages/${pirPageId}/features`, { method: 'POST', body: data })
  return json.data
}

/**
 * Changes some of a feature and returns it as it now is, its area worked out again. A null clears shape, dimensions,
 * label, pay_item_id, flag_id or reported_quantity. The backend answers 400 when nothing is sent.
 */
export async function updateFeature(featureId, data) {
  const json = await apiFetch(`/v1/features/${featureId}`, { method: 'PATCH', body: data })
  return json.data
}

/** Deletes a feature (a soft delete). */
export async function deleteFeature(featureId) {
  await apiFetch(`/v1/features/${featureId}`, { method: 'DELETE' })
}
