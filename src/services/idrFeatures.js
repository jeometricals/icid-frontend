import { apiFetch } from './apiClient'

// An IDR's detectable warning units (DWUs, pilot sweep #3 D'), as its curb segments (services/idrSegments.js): the
// DWUs it covers and the area they come to per pay item. An IDR covers by default the live DWUs on the sites its reports
// imported, changed by per-IDR overrides. Each call answers with {idr_id, status, task_order_id, frozen, counts:
// {attributed, excluded, claimed_elsewhere, total}, features: [...], pay_items: [...], unmapped}:
// - a DWU is {feature_id, pir_id, pir_page_id, page_number, feature_type, shape, dimensions ({L: width, W: depth},
//   feet), computed_quantity, reported_quantity, label, property_id, ..., display_address, pay_item_id, pay_item_ref,
//   budget_code, pay_item_description, unit, amount (its area for a pay item in SF; else null), state, override,
//   on_imported_site, claimed_by_idr_id, claimed_by_idr_number, constructed_on, deleted_at, overridden};
// - a pay item is {pay_item_id, pay_item_ref, budget_code, description, unit, amount, feature_count}.
// Who may change them, and the refusals, are the flags'.

/** Reads an IDR's DWUs, for anyone who can read the IDR. The backend answers 404 for an unknown IDR. */
export async function getIdrFeatures(idrId) {
  const json = await apiFetch(`/v1/idrs/${idrId}/attributed-features`)
  return json.data
}

/** Leaves a DWU out of an IDR and returns its DWUs as they now stand. Refusals as excludeIdrFlag's. */
export async function excludeIdrFeature(idrId, featureId) {
  const json = await apiFetch(`/v1/idrs/${idrId}/attributed-features/${featureId}/exclude`, { method: 'POST' })
  return json.data
}

/** Puts a DWU back into an IDR (or brings one in) and returns its DWUs. Refusals as includeIdrFlag's. */
export async function includeIdrFeature(idrId, featureId) {
  const json = await apiFetch(`/v1/idrs/${idrId}/attributed-features/${featureId}/include`, { method: 'POST' })
  return json.data
}
