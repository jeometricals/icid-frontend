import { formatArea } from '../../lib/flagArea'
import { CLASSIFICATIONS, awaitsConfirmation, classificationOf, isConstructed } from '../../lib/classification'
import { shapeLabel } from '../../data/flagEnums'
import { contractItemLabel } from '../ContractItemPicker'

export const EMPTY_TEXT = 'No flags yet.'

// A flag's classification as a chip in its sketch colours
function ClassificationChip({ flag }) {
  const { label, color, background } = CLASSIFICATIONS.find(({ value }) => value === classificationOf(flag))
  return <span className="rounded border px-1.5 py-0.5 text-xs font-medium text-gray-900" style={{ backgroundColor: background, borderColor: color }}>{label}</span>
}

/**
 * A flag's Quantity cell: what counts for it (its override, its share of its bundle, or its own net area), saying which
 * when it isn't its own area; a dash for an existing flag or a tree, which never count.
 * Props: flag.
 */
export function QuantityCell({ flag }) {
  if (!isConstructed(flag)) return '—'
  const note = flag.reported_quantity != null ? 'reported' : flag.bundled ? 'bundle share' : null
  return (
    <>
      {formatArea(flag.reported_quantity ?? flag.quantity ?? flag.computed_quantity)}
      {note && <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700">{note}</span>}
    </>
  )
}

/**
 * Every flag of a PIR, across all its pages, as a read-only table under the sketch workspace: page, #, classification, the
 * bundle it is in (M1), shape, pay item ("item no — description" from the project's contract items), area (computed),
 * quantity (QuantityCell), in office mode whether it is assessable, and whether it was added in the field (dashed until
 * an OE or an RE confirms it). Clicking a row (or Enter on it) jumps to the flag's page and selects it there; the
 * selected flag's row is highlighted. Nothing here is edited.
 * Props: flags, pages (for each flag's page number), contractItems, selectedId, onPick(flag, pageNumber), numbers (each
 * bundle's, by measurement id), office.
 */
export default function FlagsFallbackList({ flags, pages, contractItems, selectedId = null, onPick, numbers = {}, office = true }) {
  const pageNumberOf = (flag) => pages.find(page => page.pir_page_id === flag.pir_page_id)?.page_number ?? null

  const payItemText = (flag) => {
    if (!flag.pay_item_id) return '—'
    const item = contractItems.find(found => found.contract_item_id === flag.pay_item_id)
    return item ? contractItemLabel(item) : 'Not in the catalog'
  }

  const rows = flags
    .map(flag => ({ flag, pageNumber: pageNumberOf(flag) }))
    .sort((a, b) => (a.pageNumber ?? Infinity) - (b.pageNumber ?? Infinity) || a.flag.display_order - b.flag.display_order)

  return (
    <section aria-labelledby="flags-list-heading" className="bg-white rounded-lg shadow-sm p-6 mt-8">
      <h3 id="flags-list-heading" className="text-lg font-semibold text-gray-900 mb-4">All flags</h3>
      {rows.length === 0 ? (
        <p className="text-gray-600">{EMPTY_TEXT}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Page', '#', 'Classification', 'Bundle', 'Shape', 'Pay item', 'Area (computed)', 'Quantity', ...(office ? ['Assessable?'] : []), 'Added?'].map(heading => (
                  <th key={heading} scope="col" className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {rows.map(({ flag, pageNumber }) => (
                <tr
                  key={flag.id}
                  tabIndex={0}
                  aria-selected={flag.id === selectedId}
                  onClick={() => onPick(flag, pageNumber)}
                  onKeyDown={(e) => { if (e.key === 'Enter') onPick(flag, pageNumber) }}
                  className={`cursor-pointer text-gray-900 hover:bg-construction-50 focus:outline-none focus:bg-construction-50 ${
                    flag.id === selectedId ? 'bg-construction-50' : ''
                  }`}
                >
                  <td className="px-4 py-3 text-sm whitespace-nowrap">{pageNumber ?? '—'}</td>
                  <td className="px-4 py-3 text-sm font-medium whitespace-nowrap">{flag.display_order}</td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap"><ClassificationChip flag={flag} /></td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap">{flag.bundled ? `M${numbers[flag.measurement_id] ?? '?'}` : '—'}</td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap">{shapeLabel(flag.shape)}</td>
                  <td className="px-4 py-3 text-sm">
                    <p className="line-clamp-2 max-w-xs" title={payItemText(flag)}>{payItemText(flag)}</p>
                  </td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap tabular-nums">{formatArea(flag.computed_quantity)}</td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap tabular-nums">
                    <QuantityCell flag={flag} />
                  </td>
                  {office && (
                    <td className="px-4 py-3 text-sm whitespace-nowrap">
                      {!isConstructed(flag) ? '—' : flag.surveyed_is_assessable ? 'Yes' : 'No'}
                      {flag.is_assessable_override != null && <span className="ml-2 text-xs text-gray-600">overridden</span>}
                    </td>
                  )}
                  <td className="px-4 py-3 text-sm whitespace-nowrap">
                    {!flag.added_in_field ? '—' : awaitsConfirmation(flag)
                      ? <span className="rounded border border-dashed border-amber-600 px-1.5 py-0.5 text-xs text-amber-800">to confirm</span>
                      : 'Yes'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
