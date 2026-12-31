import { apiFetch } from './apiClient'

// A PIR's flags: the sidewalk pieces its survey sheet marks, each a shape with dimensions in feet, drawn on one of
// the PIR's pages. A flag is {id, pir_id, pir_page_id, property_id, project_id, display_order, added_in_field, shape,
// dimensions, sketch_x, sketch_y, rotation, surveyed_mark, surveyed_is_assessable, surveyed_non_assessable_reason,
// surveyed_thickness, is_constructed, pay_item_id (a contract item's contract_item_id, or null), computed_quantity
// (the area in SF, from the shape), reported_quantity (an override, or null), quantity (what counts), is_overridden,
// quantity_delta_reason, created_at, updated_at, created_by, deleted_at, deleted_by}. sketch_x / sketch_y are in the
// page's native, unrotated pixels (lib/pageGeometry.js). Reading is for anyone on the project; adding, editing and
// deleting for anyone on it but a demo user. Simplified Smart PIR: classification ('constructed_4', 'constructed_7',
// 'existing' or 'tree'), which createFlagOnPage and updateFlag take in place of the thickness and is_existing;
// added_by_role and added_flag_confirmed (a flag added in the field bills once an OE, an RE or an admin confirms it);
// is_assessable_override with its _reason, _by_name and _at (an OE's, an RE's or an admin's, null for none).

/**
 * Lists a PIR's live flags across its live pages, by display order. The backend answers 403 for a user who isn't on
 * the project and 404 for an unknown PIR.
 */
export async function listFlags(pirId) {
  const json = await apiFetch(`/v1/pirs/${pirId}/flags`)
  return json.data
}

/** Fetches one flag, soft-deleted or not. The backend answers 404 for an unknown one. */
export async function getFlag(flagId) {
  const json = await apiFetch(`/v1/flags/${flagId}`)
  return json.data
}

/**
 * Adds a flag to a page and returns it, its area computed by the backend. Takes the page's id and {display_order,
 * shape, dimensions, sketch_x, sketch_y, rotation, surveyed_mark, surveyed_is_assessable,
 * surveyed_non_assessable_reason, surveyed_thickness, added_in_field, pay_item_id, reported_quantity,
 * quantity_delta_reason}. The backend answers 422 for dimensions or values that break a rule, 400 for a replaced
 * page, a deleted PIR or property (anyone but an admin) or a pay item of another project, and 403 for a demo user.
 */
export async function createFlagOnPage(pirPageId, data) {
  const json = await apiFetch(`/v1/pir-pages/${pirPageId}/flags`, { method: 'POST', body: data })
  return json.data
}

/**
 * Changes some of a flag and returns it as it now is, its area computed again. A field left out keeps its value;
 * a null clears sketch_x, sketch_y, surveyed_non_assessable_reason, pay_item_id or quantity_delta_reason, and on
 * reported_quantity reverts to the computed area (clearing quantity_delta_reason too). The merged flag is checked as
 * a new one is (422); a new shape needs its dimensions; 400 when nothing is sent, and as createFlagOnPage otherwise.
 */
export async function updateFlag(flagId, data) {
  const json = await apiFetch(`/v1/flags/${flagId}`, { method: 'PATCH', body: data })
  return json.data
}

/**
 * Adds several flags to a page in one go and returns them, by display order: all of them, or none when one is refused
 * (the message names it: "Flag #7: ..."). Takes the page's id and 1 to 100 bodies, each as createFlagOnPage takes.
 */
export async function createFlagsOnPage(pirPageId, flags) {
  const json = await apiFetch(`/v1/pir-pages/${pirPageId}/flags/bulk`, { method: 'POST', body: { flags } })
  return json.data
}

/**
 * Makes the same change to several of a PIR's flags in one go and returns them: all of them, or none when one is refused
 * (the message names it). Takes the PIR's id, 1 to 200 flag ids and the change, as updateFlag takes it but for what is one
 * flag's own (its number, place, reported quantity and override). A flag added in the field keeps having no mark.
 */
export async function updateFlags(pirId, flagIds, patch) {
  const json = await apiFetch(`/v1/pirs/${pirId}/flags/bulk`, { method: 'PATCH', body: { flag_ids: flagIds, patch } })
  return json.data
}

/**
 * Confirms a flag an inspector added in the field, so it bills from then on, and returns it. For an OE, an RE or an
 * admin (403 otherwise); 400 for a flag that wasn't added in the field.
 */
export async function confirmFlag(flagId) {
  const json = await apiFetch(`/v1/flags/${flagId}/confirm`, { method: 'POST' })
  return json.data
}

/** Deletes a flag (a soft delete). Returns nothing; deleting one already deleted changes nothing. */
export async function deleteFlag(flagId) {
  await apiFetch(`/v1/flags/${flagId}`, { method: 'DELETE' })
}
