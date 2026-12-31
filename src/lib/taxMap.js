// A sidewalk's tax-map frontage and where it came from (Slice Y1). tax_map_source is 'mappluto_<DCP's version>'
// ('mappluto_26v2'), 'manual', or, reserved, 'pip_scrape' and 'r1k'; null when there is none.

import { format, parseISO } from 'date-fns'

const NAMED_SOURCES = { manual: 'Manual', pip_scrape: 'PIP', r1k: 'R1k' }

/** Words a tax_map_source as the Construction Report prints it: "MapPLUTO 26v2", "Manual"; null for none. */
export function taxMapSourceLabel(source) {
  if (!source) return null
  if (source.startsWith('mappluto_')) return `MapPLUTO ${source.slice('mappluto_'.length)}`
  return NAMED_SOURCES[source] ?? source
}

/** When a frontage came: "fetched 2026-11-05", "set 2026-11-05" for one typed by hand; null when not known. */
export function taxMapWhen(source, fetchedAt) {
  return fetchedAt ? `${source === 'manual' ? 'set' : 'fetched'} ${format(parseISO(fetchedAt), 'yyyy-MM-dd')}` : null
}

/** A frontage in feet as the site's page shows it: "25.00 ft"; null for none. */
export function frontageText(feet) {
  return feet == null ? null : `${Number(feet).toFixed(2)} ft`
}

/** DOF's own page of one of its tax maps (Slice Y1.5), which lists the block's inset maps too; null for none. */
export const dofMapUrl = (mapId) => (mapId ? `https://propertyinformationportal.nyc.gov/pdf/home/index/map_library/${mapId}` : null)
