import { useState } from 'react'
import { bundleFlags } from '../../services/api'
import { bundleProblem, driftText, driftedFlags, outerArea, rectanglesProblem } from '../../lib/bundleGeometry'
import { flagsOutside, outlineArea, outlineProblem, outlineSummary } from '../../lib/polygonOutline'
import Modal from '../Modal'
import { BusyLabel, SlowSaveNote } from '../SavingIndicator'
import OutlineSides from './OutlineSides'
import RectanglesEditor, { BLANK_RECTANGLE, parseRectangles } from './RectanglesEditor'

export const DRAW_FIRST = 'Draw the outline on the page first'

/**
 * Bundling the selected flags (Slice Y4a): the flags, the outline the OE measured (RectanglesEditor), the flags' own
 * areas beside the outline's, and Bundle. The backend's checks run here first (lib/bundleGeometry.js `bundleProblem`:
 * claimed, already bundled, unplaced, another classification, not one chain), so Bundle is disabled with the reason;
 * the server's refusal, if any, shows above the buttons.
 * A flag whose share would be over 25% from its first size is named, without stopping the bundle (Simplified Smart PIR).
 * "Polygon + arcs" (Phase 2b) takes an outline drawn on the page instead: onDraw closes this for the drawing and Enter
 * there opens it again with `drawn`, whose sides, area and difference from the flags' own total show here, with a warning
 * (never a refusal) naming the flags that reach outside it. Only Bundle saves.
 * While it saves, and until onBundled is done (the workspace reads its flags again: Phase 2c), it stays open with
 * "Saving…" on its button, and says so after 15 seconds.
 * Props: page (pir_page_id, scale_px_per_ft), flags (the selected ones), measured ([{L, W}] from the Measure tool, to
 * start from; none: a blank rectangle), drawn (an outline drawn on the page, or null), onDraw(), onClose, onBundled(measurement) (awaited; it closes this).
 */
export default function BundleModal({ page, flags, measured = [], drawn = null, onDraw, onClose, onBundled }) {
  const [rectangles, setRectangles] = useState(() => (measured.length > 0
    ? measured.map(({ L, W }) => ({ L: String(L), W: String(W) })) : [BLANK_RECTANGLE]))
  const [polygon, setPolygon] = useState(drawn !== null)
  const [outline, setOutline] = useState(drawn)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const ordered = [...flags].sort((a, b) => a.display_order - b.display_order)
  const scale = page.scale_px_per_ft
  const problem = bundleProblem(ordered, scale)
    ?? (!polygon ? rectanglesProblem(rectangles) : outline ? outlineProblem(outline, scale) : DRAW_FIRST)
  const total = problem ? null : polygon ? outlineArea(outline, scale) : outerArea(rectangles)
  const outside = polygon && !problem ? flagsOutside(outline, ordered, scale) : []
  const own = ordered.reduce((sum, flag) => sum + Number(flag.computed_quantity ?? 0), 0)

  const submit = async () => {
    setBusy(true)
    setError(null)
    try {
      await onBundled(await bundleFlags(page.pir_page_id, ordered.map(flag => flag.id), polygon ? outline : parseRectangles(rectangles)))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Modal
      title={`Bundle ${ordered.length} flags`}
      onClose={onClose}
      busy={busy}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">Cancel</button>
          <button type="button" onClick={submit} disabled={busy || Boolean(problem)} aria-busy={busy} className="btn-primary">
            {busy ? <BusyLabel>Saving…</BusyLabel> : 'Bundle'}
          </button>
        </>
      )}
    >
      <p className="text-sm text-gray-700 mb-2">
        Flags {ordered.map(flag => `#${flag.display_order}`).join(', ')} · their own areas {own.toFixed(2)} SF
      </p>
      <div role="group" aria-label="Kind of outline" className="mb-3 inline-flex rounded-md border border-gray-300 text-sm">
        {[[false, 'Rectangles'], [true, 'Polygon + arcs']].map(([kind, words]) => (
          <button key={words} type="button" aria-pressed={polygon === kind} disabled={busy} onClick={() => setPolygon(kind)}
            className={`px-3 py-1 font-medium first:rounded-l-md last:rounded-r-md ${polygon === kind ? 'bg-violet-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
            {words}
          </button>
        ))}
      </div>
      {polygon ? (
        <>
          <p className="text-sm text-gray-600 mb-3">
            Draw the outline on the page, corner by corner. The bundle is measured from it; each flag takes a share by its
            own area.
          </p>
          <button type="button" onClick={onDraw} disabled={busy} className="btn-secondary text-sm">
            {outline ? 'Draw it again' : 'Draw outline'}
          </button>
          {outline && (
            <>
              <p className="mt-3 text-sm font-medium text-gray-900">{outlineSummary(outline)}</p>
              <OutlineSides outline={outline} scale={scale} onChange={setOutline} disabled={busy} />
              <p className="mt-2 text-right text-sm font-medium text-gray-900" data-testid="outline-total">
                Outline: {total === null ? '—' : `${total.toFixed(2)} SF`}
              </p>
            </>
          )}
          {outside.length > 0 && (
            <p className="mt-2 text-xs text-amber-700" data-testid="outline-outside">
              Flag{outside.length === 1 ? '' : 's'} {outside.map(flag => `#${flag.display_order}`).join(', ')} reach
              {outside.length === 1 ? 'es' : ''} outside the outline: check it before bundling.
            </p>
          )}
        </>
      ) : (
        <>
      <p className="text-sm text-gray-600 mb-3">
        Enter the outline as measured on site: 1 to 3 rectangles (an L or a T takes 2 or 3). The bundle is measured from
        it; each flag takes a share by its own area.
      </p>
      <RectanglesEditor rectangles={rectangles} onChange={setRectangles} disabled={busy} />
        </>
      )}
      {total !== null && Math.abs(total - own) >= 0.005 && (
        <p className="mt-2 text-xs text-amber-700" data-testid="outline-differs">
          The outline differs from the flags' own areas by {(total - own).toFixed(2)} SF: the bundle's
          quantities follow the outline.
        </p>
      )}
      {total !== null && driftedFlags(ordered, total).map(({ flag, pct }) => (
        <p key={flag.id} className="mt-1 text-xs text-amber-700" data-testid="drift-warning">
          Flag #{flag.display_order}'s share is {driftText(pct)}: check the outline.
        </p>
      ))}
      {problem && <p className="mt-3 text-sm text-gray-700" data-testid="bundle-problem">{problem}</p>}
      {busy && <SlowSaveNote />}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">Couldn't bundle the flags: {error}</p>}
    </Modal>
  )
}
