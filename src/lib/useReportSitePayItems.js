import { useCallback } from 'react'
import usePayItemSources from './usePayItemSources'
import useIdrGeometry from './useIdrGeometry'
import { siteGeometryRows } from './idrSiteContext'

/**
 * A report's imported sites' pay items (Slice X), for its Imported sites card and its Pay Items card: the IDR's pay
 * items by source (usePayItemSources) and its attributed flags, curb segments and DWUs (useIdrGeometry), read together.
 * Takes the IDR's and the report's ids and the report's sites (useReportSites' rows).
 * Returns {sources, geometry, sitePayItems, siteRows, reload()}:
 * - sitePayItems: site id → its rows, [{amount, unit}]: what its flags, then its curb segments, come to for this IDR (as
 *   its own page's table counts them), then the pay items entered on it; an override entered on it (overrides_auto,
 *   Slice X.1) replaces the auto row of the same item number and budget code instead of adding to it;
 * - siteRows: the same summed per pay item over the report's sites, [{key, pay_item_ref, budget_code, description,
 *   unit, amount, sites: [{site, amount}]}], by item number then budget code;
 * - reload(): reads both again (after a site is imported or removed).
 */
export default function useReportSitePayItems(idrId, reportId, sites) {
  const sources = usePayItemSources(idrId, reportId)
  const geometry = useIdrGeometry(idrId)
  const { reload: reloadSources } = sources
  const { reload: reloadGeometry } = geometry
  const reload = useCallback(() => { reloadSources(); reloadGeometry() }, [reloadSources, reloadGeometry])

  const sitePayItems = {}
  const byKey = new Map()
  const add = (site, row) => {
    const key = `${row.pay_item_ref ?? ''}|${row.budget_code ?? ''}`
    const entry = byKey.get(key) ?? {
      key, pay_item_ref: row.pay_item_ref, budget_code: row.budget_code, description: row.description, unit: row.unit,
      amount: 0, sites: [],
    }
    entry.amount += Number(row.amount)
    const part = entry.sites.find(s => s.site.id === site.id)
    if (part) part.amount += Number(row.amount)
    else entry.sites.push({ site, amount: Number(row.amount) })
    byKey.set(key, entry)
  }

  // Each site's rows: its auto rows, then the lines entered on it; an override line replaces its auto row's amount
  const bySite = new Map(sites.map(site => {
    const auto = siteGeometryRows(geometry.flags, geometry.segments, site.property_id, geometry.features)
    const rows = [...auto.filter(row => row.flags), ...auto.filter(row => !row.flags)].map(row => ({ ...row, auto: true }))
    return [site.id, rows]
  }))
  for (const item of sources.data?.pay_items ?? []) {
    for (const line of item.site_lines) {
      const rows = bySite.get(line.site_id) ?? []
      const replaced = line.overrides_auto && rows.find(row =>
        row.auto && !row.overridden && row.pay_item_ref === item.pay_item_ref && row.budget_code === item.budget_code)
      if (replaced) {
        replaced.amount = Number(line.amount)
        replaced.overridden = true
      } else {
        rows.push({ ...item, amount: Number(line.amount) })
      }
      bySite.set(line.site_id, rows)
    }
  }
  for (const [siteId, rows] of bySite) {
    sitePayItems[siteId] = rows.map(row => ({ amount: row.amount, unit: row.unit }))
    const site = sites.find(s => s.id === siteId)
    if (site) for (const row of rows) add(site, row)
  }

  const siteRows = [...byKey.values()]
    .map(row => ({ ...row, amount: Math.round(row.amount * 100) / 100 }))
    .sort((a, b) => `${a.pay_item_ref} ${a.budget_code}`.localeCompare(`${b.pay_item_ref} ${b.budget_code}`))

  return { sources, geometry, sitePayItems, siteRows, reload }
}
