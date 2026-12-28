// Applying a flag template to several flags (Slice Bulk Measurement A)

/**
 * Applies a template's patch to each flag in turn, one PATCH at a time, in the order given; stops at the first that
 * fails, leaving those already saved as they are and the rest untouched. Takes the flags, the template, the PATCH
 * function (`updateFlag(id, body)`) and `onProgress(done, total)`, called before each PATCH with the count so far.
 * Returns `{saved: [flags as the backend returned them], failed: {flag, message} or null}`.
 */
export async function applyTemplate(flags, template, updateFlag, onProgress) {
  const saved = []
  for (const [index, flag] of flags.entries()) {
    onProgress?.(index, flags.length)
    try {
      saved.push(await updateFlag(flag.id, structuredClone(template.patch)))
    } catch (err) {
      return { saved, failed: { flag, message: err.message } }
    }
  }
  return { saved, failed: null }
}

/**
 * The flags a Shift-click selects: those on the clicked flag's page whose display order lies between the anchor's
 * (the flag last clicked) and the clicked one's, both included. Takes the PIR's flags, the anchor's id (or null) and
 * the clicked flag. Returns their ids by display order; only the clicked one when the anchor is gone or on another page.
 */
export function rangeIds(flags, anchorId, clicked) {
  const anchor = flags.find(flag => flag.id === anchorId)
  if (!anchor || anchor.pir_page_id !== clicked.pir_page_id) return [clicked.id]
  const low = Math.min(anchor.display_order, clicked.display_order)
  const high = Math.max(anchor.display_order, clicked.display_order)
  return flags
    .filter(flag => flag.pir_page_id === clicked.pir_page_id && flag.display_order >= low && flag.display_order <= high)
    .sort((a, b) => a.display_order - b.display_order)
    .map(flag => flag.id)
}

/** The toolbar's count: "3 flags selected", with "(2 on this page)" when the PIR has more than one page. */
export function selectionText(total, onThisPage, pageCount) {
  const text = `${total} flag${total === 1 ? '' : 's'} selected`
  return pageCount > 1 ? `${text} (${onThisPage} on this page)` : text
}
