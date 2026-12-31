import { useCallback, useEffect, useRef, useState } from 'react'
import { Combine, Grid3x3, MoveDiagonal, PenTool, RotateCw, Rows3, Ruler, Sparkles } from 'lucide-react'
import {
  confirmFlag, createFeature, createFlagOnPage, createSegment, deleteFlag, updateFeature, getContractItems, getMeasurement, getPageTitleBlock, listFlagNonAssessableAreas, listFlags,
  listPirFeatures, listPirMatchLines, listPirSegments, putSidewalkStrip, updateFlag, updateFlags, updateMeasurement,
} from '../../services/api'
import { awaitsConfirmation, classificationOf } from '../../lib/classification'
import { isCover, newCoverValues } from '../../lib/covers'
import { addedFlagValues, inheritsFrom, newFlagValues } from '../../lib/flags'
import { polygonArea } from '../../lib/flagArea'
import { flagOutline } from '../../lib/flagGeometry'
import { arrowProblem, drawnFeet, rectanglesFrom } from '../../lib/measureArrows'
import { storeMode, storedMode } from '../../lib/sketchView'
import { MAX_TEMPLATE_FLAGS, patchFrom, rangeIds, selectionText } from '../../lib/flagTemplates'
import { firstFlagSeed, storeLastFlag } from '../../lib/lastFlag'
import { BUILTIN_FLAG_TEMPLATES } from '../../data/flagTemplates'
import { AUTO_DETECT_ENABLED } from '../../data/features'
import { isDwu, isSquareFoot, newDwuValues } from '../../lib/dwu'
import { bundleNumbers } from '../../lib/bundleGeometry'
import { MAX_VERTICES, isPolygon, outlineArea, outlineBody, outlineOf, outlineProblem } from '../../lib/polygonOutline'
import { matchLineCaption, partnerOf } from '../../lib/matchLines'
import { centreOf, scrollWindowTo, topOf } from '../../lib/pageScroll'
import { scaleText } from '../../lib/pirs'
import { isLinearFoot, mostUsedLfItem } from '../../lib/segmentItems'
import { flagsToFlip, overlapArea, stripFrontageFt, stripProblem } from '../../lib/stripGeometry'
import ConfirmDialog from '../ConfirmDialog'
import AddFlagPopover from './AddFlagPopover'
import AddedFlagsQueue from './AddedFlagsQueue'
import ArrowPopover from './ArrowPopover'
import BundleModal from './BundleModal'
import BundlePanel from './BundlePanel'
import CalibrateControl from './CalibrateControl'
import CoverPanel from './CoverPanel'
import CoverPopover from './CoverPopover'
import CurbBar from './CurbBar'
import CurbControl, { CURB_NO_ROLE, CURB_NO_SCALE } from './CurbControl'
import DwuPanel from './DwuPanel'
import FlagPanel from './FlagPanel'
import FlagsFallbackList from './FlagsFallbackList'
import LayBar from './LayBar'
import LayPopover from './LayPopover'
import MeasureBar from './MeasureBar'
import ModeSwitch from './ModeSwitch'
import OutlineBar from './OutlineBar'
import SegmentsTable from './SegmentsTable'
import SegmentPanel from './SegmentPanel'
import ShapeToolbar from './ShapeToolbar'
import SketchCanvas from './SketchCanvas'
import SketchLegend from './SketchLegend'
import ShortcutsHelp from './ShortcutsHelp'
import StripControl, { STRIP_NO_ROLE, STRIP_NO_SCALE } from './StripControl'
import TemplateMenu, { SAVE_ONE_FLAG, SAVE_QUADRANT, TEMPLATE_NO_SELECTION } from './TemplateMenu'
import TemplateModal from './TemplateModal'
import ZoomControls from './ZoomControls'
import { TOOL_BUTTON } from './toolStyles'
import useFlagTemplates from './useFlagTemplates'
import useLaying from './useLaying'
import useSketchZoom from './useSketchZoom'
import Toast from '../Toast'

export const NO_SCALE_REASON = "Set this page's scale (or calibrate) to draw flags."
export const SELECT_HINT = 'Select flags to use these tools'
export const PANEL_EMPTY_TEXT = 'Select a flag to see its details.'
export const PANEL_EMPTY_WRITER_TEXT = 'Pick a shape and click the page to add a flag, or select one to edit it.'
export const AI_DETECT_TOOLTIP = 'Available when Vercel Pro is enabled (R1k).'
export const STRIP_CLEAR_TITLE = 'Clear the sidewalk strip?'
export const STRIP_CLEAR_MESSAGE = 'The strip is removed. Flags it marked non-assessable stay non-assessable: revert each '
  + 'one in the flag editor if needed.'
// After a scroll the workspace makes, how long the page it went to stands before the observer may report another (ms)
const SETTLE_MS = 250
// The bundle button's reasons for being disabled (Slice Y4a)
export const BUNDLE_NO_ROLE = 'Only an OE, an RE or an admin bundles flags.'
export const BUNDLE_SELECT = 'Ctrl- or Cmd-click two or more flags to bundle them.'
export const BUNDLE_LINE_READER = 'Bundled with other flags into one measurement.'
export const BUNDLE_CROSS_PAGE = 'The flags are on more than one page'
export const BUNDLE_CORNER_QUADRANT = "Corner-quadrant flags can't be bundled"
export const BUNDLE_EXISTING = "Existing flags can't be bundled"
export const BUNDLE_TREE = "Trees can't be bundled"
export const DRAW_TITLE = 'Draw the bundle\'s outline on the page, corner by corner'
export const FEW_CORNERS = 'An outline takes three corners or more.'
export const COVER_CLAIMED = 'is claimed by an approved IDR: unlock that IDR to place a cover on it.'

// Adds a point unless it is on the last, within `same` page pixels (a double-click's second click)
const withPoint = (current, point, same = 3) => {
  const last = current[current.length - 1]
  return last && Math.hypot(point.x - last.x, point.y - last.y) < same ? current : [...current, point]
}

/** What a saved strip did, for its toast. */
export function stripSavedText(flipped, claimed) {
  let text = `Sidewalk strip saved; ${flipped} flag${flipped === 1 ? '' : 's'} marked non-assessable (outside the strip).`
  if (claimed > 0) {
    text += ` ${claimed} claimed flag${claimed === 1 ? ' is' : 's are'} outside it but ${claimed === 1 ? 'was' : 'were'} not changed.`
  }
  return text
}

// A button for a feature still to come: always disabled, its tooltip saying when it comes (on a wrapper too, since a
// disabled button shows no tooltip in every browser)
function ComingButton({ icon: Icon, label, tooltip }) {
  return (
    <span title={tooltip} className="inline-flex">
      <button type="button" disabled title={tooltip} className={TOOL_BUTTON}>
        <Icon className="h-4 w-4" />
        <span>{label}</span>
      </button>
    </span>
  )
}

// Whether a key press belongs to a form control (or a modifier shortcut), not to the sketch
const typingIn = (e) => e.ctrlKey || e.metaKey || e.altKey
  || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) || e.target?.isContentEditable

/**
 * The sketch workspace of a PIR (Slice Y4b: every page in one scroll). A sticky toolbar (shapes, the curb tool, Bundle
 * flags) over the pages stacked top to bottom, each with a static header bar of its own (its number and scale, Rotate,
 * Set scale, Calibrate and its sidewalk strip) above its sketch (SketchCanvas); beside them a sticky panel (the selected
 * flag's FlagPanel, a bundle's or a curb's); every flag of the PIR in a read-only list below (FlagsFallbackList), then
 * its curb segments (SegmentsTable). Reads the PIR's flags, contract items, features, segments, match lines and each
 * page's title block (for its strip) when it mounts (render it with a key that changes when the pages are replaced).
 * A writer places a flag by arming a shape and clicking a scaled page (the defaults of lib/flags.js `newFlagValues`,
 * then it is selected; the shape stays armed until Esc or its button), drags a selected flag to move it (saved on
 * release; a refusal puts it back), deletes the selected flag with the Delete key or the panel's button, and
 * calibrates a page's scale from its header. A reader (a demo user, or anyone but an admin on a deleted site) gets the
 * same views with the toolbar, the headers' writes and the panel disabled. Clicking a list row scrolls to its page and
 * selects the flag. Features, non-assessable areas and segments are drawn on their pages. "Auto-detect with AI" is
 * hidden until it ships (data/features.js). A flag an approved IDR claimed carries an "IDR #042" badge on the
 * page and a line in its panel; either opens that IDR (onOpenIdr).
 * A page's sidewalk strip (Slice Y1.5; StripControl in its header): read off its title block, drawn red with its
 * property line heavier, shown or hidden. A strip writer (an OE or RE on the project, or an admin) draws it on a
 * scaled page: clicks add points (the property line first), Enter, a double-click or Finish saves it
 * (putSidewalkStrip), Esc or Cancel drops it; while drawing, the flags it would mark non-assessable are tinted red
 * (lib/stripGeometry.js, the backend's own test). The save's toast says how many flags were marked and how many
 * claimed ones were left. Clear asks first and warns that marked flags stay so. One page is drawn on at a time.
 * Bundles (Slice Y4a): Ctrl- or Cmd-click adds flags to the selection; "Bundle flags" (an OE, an RE or an admin, two
 * or more selected, all on one page, none a corner quadrant: Slice Y5) opens BundleModal for the outline measured. Bundles are drawn with their members
 * outlined in violet and an "M1" label (numbered per PIR by lowest flag number); the label, or "Open bundle" on a
 * bundled flag's panel, opens BundlePanel. Anyone else sees "Bundled" on a bundled flag. The PIR's flags are read again
 * after a bundle is formed, changed or broken up.
 * Curbs (Slice Y4a; CurbControl): a writer picks the type and pay item and draws a curb on one page as the strip is
 * drawn (its first click picks the page), saved on Finish, Enter or a double-click (createSegment). Clicking a curb
 * opens SegmentPanel.
 * Detectable warning units (pilot sweep #3 D'): a writer arms "DWU" in the toolbar and clicks a scaled page to place a
 * 2' x 4' unit there (createFeature; the backend gives it 4.13 DE), then it is selected; clicking one opens DwuPanel
 * (width, depth, rotation, pay item, area). A writer drags a DWU to move it and its round handle to turn it, each saved
 * on release (updateFeature; a refusal puts it back).
 * Scrolling (Slice Y4b): the page in view (the one across a line a third of the way down the window) is reported to
 * onPageVisible, for the URL's ?page= (not while a scroll this makes is under way). On mount it scrolls to initialFlagId's page, else to
 * initialPageNumber. [ and ] scroll to the page before or after the one in view, 1-9 to that page (not while typing or
 * with a dialog open). Match lines (R1h.1a's) are drawn on their pages with MATCH LINE "A" — SEE PAGE 2; clicking a
 * caption eases the window (300 ms) to centre its partner line, whose caption lights up for a moment.
 * Bulk measurement (Slice Bulk Measurement A): a new flag inherits the last saved flag's classification, pay item,
 * rotation and defect codes (its dimensions too when the shape matches; lib/flags.js newFlagValues), none on a fresh
 * load, but on a PIR without flags, whose first takes the person's last flag from any PIR (Slice Bulk Measurement B;
 * lib/lastFlag.js, turned off in the user menu). Shift-click adds a range of the page's flags (by display order) to the selection, Esc clears it (after any armed
 * shape), and the selection stays across pages. A writer's toolbar counts it and offers "Apply template" (TemplateMenu, or
 * T, then 1, 2 or 3 for a built-in one): every flag in one go (updateFlags), or none when one is refused; the selection
 * stays afterwards. The menu lists the saved templates too (useFlagTemplates), saves the one selected flag as one and
 * edits and deletes them (TemplateModal; Slice Bulk Measurement B).
 * "Row" and "Area" (Slice Bulk Measurement B; useLaying, LayPopover): a dragged run filled with flags edge to edge, and a
 * drawn area cut into flags of equal size, all added in one go and then selected.
 * Corner quadrants (Slice Corner Quadrant Refinements; SketchCanvas): drawn with a dashed boundary, their R1, R2, H, A
 * and B as dimension lines and C as a label (an eye hides them), the flags they claim striped. A writer drags a
 * selected one's handles to reshape it (saved at once, C unchanged); "Reset to auto" over its panel puts back the
 * measurements it had before its first drag (until new ones are typed).
 * Simplified Smart PIR: field mode leaves out assessability, the strip and the overrides, office mode shows them with the
 * added flags to confirm (ModeSwitch; kept per user, `defaultMode` until picked). "Add flag" asks what the flag is
 * where the page is clicked; "Cover" what the cover is, taking one with a size off the flag under it; a selected cover
 * opens CoverPanel. "Measure" (whoever bundles) draws arrows from corner to corner, each with its measured feet, whose
 * rectangles fill in the bundle's outline (MeasureBar); they aren't saved. "Draw outline" (Phase 2b) draws the selected
 * flags' outline on their page: each click a corner, its side's measured length asked for (what is drawn, to begin with)
 * unless both its ends are flags' corners; Shift-click makes a side an arc; Enter opens BundleModal with it, Esc drops it.
 * Selecting a bundle drawn that way lets its corners and arcs be dragged, saved at once (updateMeasurement); it is dashed
 * while it needs re-measuring. Outlines are read for those who bundle; anyone else sees the members' rings. Every page zooms together (useSketchZoom), and
 * one legend floats over the window (SketchLegend).
 * The toolbar (Slice Toolbar Reorganization) is two rows, since the page is never wider than 1280 px: the drawing tools, the
 * mode and "?" (ShortcutsHelp) on the first; on the second, always there for a writer so nothing moves under the pointer, the
 * line of the tool in use (CurbBar, MeasureBar, OutlineBar, LayBar) or else the selection's tools. The zoom floats over the
 * pages' bottom right corner (ZoomControls). R, A and C start Row, Area and a curb. No test sees a row overflow: check it in
 * a browser at 1280 px, as an inspector and as an OE or RE.
 * Props: userId, defaultMode ('field' | 'office'), pir (id, project_id), pages, writer, stripWriter, bundleWriter (an OE, an RE or an admin: bundles),
 * onPageSaved(page) (a scale calibrated), onRotate(page), onSetScale(page), pageBusy (a page action under way),
 * onImageError, initialFlagId (?flag=), initialPageNumber (?page=), onPageVisible(pageNumber), onOpenIdr(flag).
 */
export default function SketchWorkspace({
  pir, pages, writer, stripWriter = false, bundleWriter = false, onPageSaved, onRotate, onSetScale, pageBusy = false,
  onImageError, initialFlagId = null, initialPageNumber = 1, onPageVisible, onOpenIdr, userId = null, defaultMode = 'office',
}) {
  const [flags, setFlags] = useState([])
  const [areas, setAreas] = useState([])
  const [features, setFeatures] = useState([])
  const [segments, setSegments] = useState([])
  const [matchLines, setMatchLines] = useState([])
  const [contractItems, setContractItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [attempt, setAttempt] = useState(0) // bump to retry

  const [selectedIds, setSelectedIds] = useState(initialFlagId ? [initialFlagId] : [])
  const [selectedBundle, setSelectedBundle] = useState(null)
  const [selectedSegment, setSelectedSegment] = useState(null)
  const [selectedFeature, setSelectedFeature] = useState(null)
  const [bundling, setBundling] = useState(false)
  const [drawingCurb, setDrawingCurb] = useState(false)
  const [curbPage, setCurbPage] = useState(null) // the page a curb is being drawn on (its first click's)
  const [curbPoints, setCurbPoints] = useState([])
  const [curbBusy, setCurbBusy] = useState(false)
  const [curbType, setCurbType] = useState('curb_concrete')
  const [curbPayItem, setCurbPayItem] = useState(undefined) // undefined until the PIR's curbs are read
  const [activeShape, setActiveShape] = useState(null)
  const [calibratingPage, setCalibratingPage] = useState(null)
  const [calibratePoints, setCalibratePoints] = useState([])
  const [actionError, setActionError] = useState(null)
  const [toast, setToast] = useState(null)
  const [strips, setStrips] = useState({}) // each page's saved strip points (null for none), by page id
  const [hiddenStrips, setHiddenStrips] = useState([]) // pages whose strip is hidden
  const [stripPage, setStripPage] = useState(null) // the page a strip is being drawn on
  const [stripPoints, setStripPoints] = useState([])
  const [stripBusy, setStripBusy] = useState(false)
  const [clearing, setClearing] = useState(null) // {pageId, error} while a clear is being confirmed
  const [highlightedLine, setHighlightedLine] = useState(null)
  // Slice Bulk Measurement A: the last flag saved (a new flag inherits from it; not kept across reloads), the flag a
  // Shift-click ranges from, the page in view (for the selection count) and a template being applied
  const [lastSaved, setLastSaved] = useState(null)
  const [anchorId, setAnchorId] = useState(initialFlagId)
  const [pageInView, setPageInView] = useState(initialPageNumber)
  const [applying, setApplying] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false) // the list of shortcuts
  const [templateForm, setTemplateForm] = useState(null) // {template (null for a new one), busy, error}
  const [deletingTemplate, setDeletingTemplate] = useState(null) // {template, busy, error}
  const savedTemplates = useFlagTemplates(pir.project_id)
  const [templateRound, setTemplateRound] = useState(0) // bumped after a template or a reshape: the panel reads afresh
  // Corner quadrants reshaped on the sketch (Slice Corner Quadrant Refinements): each one's shape before its first drag,
  // which "Reset to auto" puts back, by flag id
  const [reshaped, setReshaped] = useState({})

  const [pickedMode, setPickedMode] = useState(() => storedMode(userId))
  const [placing, setPlacing] = useState(null) // {page, point, at, flag, busy}: an added flag or a cover being described
  const [measuring, setMeasuring] = useState(false)
  const [arrows, setArrows] = useState([]) // the arrows measured: lib/measureArrows.js
  const [arrowDraft, setArrowDraft] = useState(null) // {page, from, to, at}: an arrow waiting for its feet
  const [measurements, setMeasurements] = useState({}) // the bundles as last read (whoever bundles), by id
  const [outlineRound, setOutlineRound] = useState(0) // bumped when a bundle changed on the page: read and shown afresh
  const [outlineBusy, setOutlineBusy] = useState(false) // an outline changed on the page is being saved
  const outlineEdits = useRef(0) // counts the changes: a read begun before one is stale
  // An outline being drawn: {pageId, flagIds, points: [{x, y, snapped}], arcs: {side index: bulge}}; null for none
  const [tracing, setTracing] = useState(null)
  const [cornerDraft, setCornerDraft] = useState(null) // {point, at, drawn}: a corner waiting for its side's length
  const [traced, setTraced] = useState(null) // {pageId, flagIds, outline}: drawn, waiting for "Bundle"
  const [confirmingFlag, setConfirmingFlag] = useState(null)
  const office = (pickedMode ?? defaultMode) === 'office'

  const stackRef = useRef(null)
  const blocks = useRef({}) // each page's block, by page number
  const toolbarRef = useRef(null)
  const scrolling = useRef(false) // a scroll this makes is under way: the URL waits for it
  const shown = useRef(null) // the page last reported in view
  const landed = useRef(false) // the deep link has been followed

  // Each page's strip, off its title block (none when it has no title block, or it can't be read)
  const pageIds = pages.map(page => page.pir_page_id).join()
  useEffect(() => {
    let ignore = false
    Promise.all(pages.map(page => getPageTitleBlock(page.pir_page_id)
      .then(block => [page.pir_page_id, block?.sidewalk_strip_points ?? null])
      .catch(() => [page.pir_page_id, null])))
      .then(found => { if (!ignore) setStrips(Object.fromEntries(found)) })
    return () => { ignore = true }
  }, [pageIds]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let ignore = false
    setLoading(true)
    setLoadError(null)
    Promise.all([listFlags(pir.id), getContractItems(pir.project_id), listPirFeatures(pir.id), listPirSegments(pir.id),
      listPirMatchLines(pir.id).catch(() => [])])
      .then(async ([foundFlags, foundItems, foundFeatures, foundSegments, foundLines]) => {
        // There is no list of areas per PIR: ask each flag that has some
        const withAreas = foundFlags.filter(flag => flag.non_assessable_areas_count > 0)
        const foundAreas = (await Promise.all(withAreas.map(flag => listFlagNonAssessableAreas(flag.id)))).flat()
        if (ignore) return
        setFlags(foundFlags)
        setContractItems(foundItems)
        setFeatures(foundFeatures)
        setSegments(foundSegments)
        setMatchLines(foundLines ?? [])
        setAreas(foundAreas)
        setCurbPayItem(current => (current === undefined
          ? mostUsedLfItem(foundItems.filter(isLinearFoot), foundSegments) : current))
      })
      .catch(err => { if (!ignore) setLoadError(err.message) })
      .finally(() => { if (!ignore) setLoading(false) })
    return () => { ignore = true }
  }, [pir.id, pir.project_id, attempt])

  // The bundles' outlines, for whoever bundles: read when a bundle comes, goes or one of its flags changes
  const bundledKey = JSON.stringify(flags.filter(flag => flag.bundled).map(flag => [flag.measurement_id, flag.id, flag.shape,
    flag.dimensions, flag.surveyed_thickness, flag.pay_item_id, flag.computed_quantity, flag.net_quantity]))
  useEffect(() => {
    if (!bundleWriter) return undefined
    let ignore = false
    const edits = outlineEdits.current
    const ids = [...new Set(flags.filter(flag => flag.bundled).map(flag => flag.measurement_id))]
    Promise.all(ids.map(async id => {
      try {
        return [id, await getMeasurement(id)]
      } catch {
        return [id, null] // its members' rings are drawn
      }
    })).then(found => { if (!ignore && edits === outlineEdits.current) setMeasurements(Object.fromEntries(found.filter(([, bundle]) => bundle))) })
    return () => { ignore = true }
  }, [bundledKey, bundleWriter, outlineRound]) // eslint-disable-line react-hooks/exhaustive-deps

  const pageOf = (id) => pages.find(page => page.pir_page_id === id) ?? null
  const scaledPages = pages.filter(page => page.scale_px_per_ft != null)
  const canDraw = writer && scaledPages.length > 0
  // One flag selected: its panel; several: the bundle button (all on one page)
  const selectedFlags = flags.filter(flag => selectedIds.includes(flag.id))
  const selected = selectedFlags.length === 1 ? selectedFlags[0] : null
  const onePage = new Set(selectedFlags.map(flag => flag.pir_page_id)).size <= 1
  // A corner quadrant is measured on its own, never in a bundle (Slice Y5)
  const quadrant = selectedFlags.some(flag => flag.shape === 'corner_quadrant')
  // Nor is an existing flag, which is never billed (pilot sweep #3)
  const existing = selectedFlags.some(flag => classificationOf(flag) === 'existing')
  const tree = selectedFlags.some(flag => classificationOf(flag) === 'tree')
  const canBundle = selectedFlags.length >= 2 && onePage && !quadrant && !existing && !tree
  const bundleBar = quadrant ? BUNDLE_CORNER_QUADRANT : tree ? BUNDLE_TREE : existing ? BUNDLE_EXISTING : BUNDLE_CROSS_PAGE
  const numbers = bundleNumbers(flags)
  const lfItems = contractItems.filter(isLinearFoot)
  const pickedSegment = segments.find(segment => segment.segment_id === selectedSegment) ?? null
  const pickedDwu = features.find(feature => feature.feature_id === selectedFeature && isDwu(feature)) ?? null
  const pickedCover = features.find(feature => feature.feature_id === selectedFeature && isCover(feature)) ?? null
  const sfItems = contractItems.filter(isSquareFoot)
  const drawingStrip = stripPage !== null
  const calibrating = calibratingPage !== null
  const stripOn = pageOf(stripPage)
  const wouldFlip = drawingStrip && stripPoints.length >= 3
    ? flagsToFlip(stripPoints, flags.filter(flag => flag.pir_page_id === stripPage), stripOn?.scale_px_per_ft) : []

  // How much of a flag lies inside its page's strip, 0 to 1; null without a strip, a scale or a place. A preview only
  const stripShareOf = (flag) => {
    const strip = strips[flag.pir_page_id]
    const outline = flagOutline(flag, pageOf(flag.pir_page_id)?.scale_px_per_ft)
    const area = polygonArea(outline)
    return strip && area > 0 ? Math.min(1, overlapArea(outline, strip) / area) : null
  }

  // The last flag saved here, which the next new one inherits from; kept for the next PIR's first flag too
  const remember = (saved) => {
    if (!inheritsFrom(saved)) return
    setLastSaved(saved)
    storeLastFlag(userId, saved)
  }
  const laying = useLaying({
    pages,
    flags,
    templates: [...BUILTIN_FLAG_TEMPLATES, ...(savedTemplates.saved ?? [])],
    scaleReason: (page) => `Page ${page.page_number}: ${NO_SCALE_REASON}`,
    onProblem: setActionError,
    onAdded: (created) => {
      setFlags(current => [...current, ...created])
      remember(created.at(-1))
      setSelectedId(null)
      setSelectedIds(created.map(flag => flag.id))
      const [first, last] = [created[0], created.at(-1)]
      setToast(created.length === 1 ? `Flag #${first.display_order} added.`
        : `${created.length} flags added: #${first.display_order} to #${last.display_order}.`)
    },
  })

  const setSelectedId = (id) => {
    setSelectedIds(id ? [id] : [])
    setAnchorId(id)
    setSelectedBundle(null)
    setSelectedSegment(null)
    setSelectedFeature(null)
  }
  const toggleSelected = (id) => {
    setSelectedIds(current => (current.includes(id) ? current.filter(found => found !== id) : [...current, id]))
    setAnchorId(id)
    setSelectedBundle(null)
    setSelectedSegment(null)
    setSelectedFeature(null)
  }
  // Shift-click: the flags between the last clicked and this one, on this page, by display order, added to the selection
  const rangeSelect = (id) => {
    const clicked = flags.find(flag => flag.id === id)
    if (!clicked) return
    const range = rangeIds(flags, anchorId, clicked)
    setSelectedIds(current => [...current, ...range.filter(found => !current.includes(found))])
    setSelectedBundle(null)
    setSelectedSegment(null)
    setSelectedFeature(null)
  }
  const openBundle = (id) => {
    setSelectedIds([])
    setSelectedSegment(null)
    setSelectedFeature(null)
    setSelectedBundle(id)
  }
  const openSegment = (id) => {
    setSelectedIds([])
    setSelectedBundle(null)
    setSelectedFeature(null)
    setSelectedSegment(id)
  }
  const openFeature = (id) => {
    setSelectedIds([])
    setSelectedBundle(null)
    setSelectedSegment(null)
    setSelectedFeature(id)
  }
  // The PIR's flags again, quietly: a bundle formed, changed or broken up changes their measurement and quantities. What
  // waited on them (done) follows in the same render, whether or not they could be read
  const refreshFlags = async (done) => {
    try {
      setFlags(await listFlags(pir.id))
    } catch (err) {
      setActionError(`Couldn't read the flags again: ${err.message}`)
    }
    done?.()
  }

  // Scrolling: to a page's top, under the sticky toolbar; the URL waits until it is there, and the page it was sent to
  // stands a moment (SETTLE_MS) against the observer's last reports of the scroll
  const scrollTo = useCallback(async (top, { smooth, pageNumber }) => {
    scrolling.current = true
    await scrollWindowTo(top, { smooth })
    if (pageNumber && pageNumber !== shown.current) {
      shown.current = pageNumber
      setPageInView(pageNumber)
      onPageVisible?.(pageNumber)
    }
    window.setTimeout(() => { scrolling.current = false }, SETTLE_MS)
  }, [onPageVisible])
  const scrollToPage = useCallback((pageNumber, smooth = true) => {
    const block = blocks.current[pageNumber]
    if (!block) return
    scrollTo(topOf(block, (toolbarRef.current?.offsetHeight ?? 0) + 8), { smooth, pageNumber })
  }, [scrollTo])

  const { zoom, zoomIn, zoomOut, fit, reset } = useSketchZoom({
    stackRef,
    roomAbove: () => toolbarRef.current?.offsetHeight ?? 0,
    onFitted: useCallback(() => scrollToPage(shown.current ?? 1, false), [scrollToPage]),
  })

  // The page in view: the one across a line a third of the way down the window (a thin band; between pages, none, and
  // the last one stands; above the first page, the first)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const inView = new Set()
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const number = Number(entry.target.dataset.pageNumber)
        if (entry.isIntersecting) inView.add(number)
        else inView.delete(number)
      }
      if (scrolling.current || !landed.current) return // nothing reported before the deep link is followed
      const firstTop = blocks.current[1]?.getBoundingClientRect().top
      if (inView.size === 0 && !(firstTop > window.innerHeight / 3)) return
      const first = inView.size === 0 ? 1 : Math.min(...inView)
      if (first !== shown.current) {
        shown.current = first
        setPageInView(first)
        onPageVisible?.(first)
      }
    }, { rootMargin: '-33% 0px -66% 0px' })
    Object.values(blocks.current).forEach(block => block && observer.observe(block))
    return () => observer.disconnect()
  }, [loading, pageIds, onPageVisible]) // eslint-disable-line react-hooks/exhaustive-deps

  // On mount, once the flags are read: to ?flag='s page, else to ?page=
  useEffect(() => {
    if (loading || landed.current) return
    landed.current = true
    const flagPage = initialFlagId ? pageOf(flags.find(flag => flag.id === initialFlagId)?.pir_page_id) : null
    const target = flagPage?.page_number ?? initialPageNumber
    // A page past the first is reported once it is reached, so a ?page= out of range is put right in the URL
    if (target > 1) scrollToPage(target, false)
    else shown.current = target
  }, [loading]) // eslint-disable-line react-hooks/exhaustive-deps

  // A match line's caption: to its partner line, centred; the partner's caption lights up a moment
  const goToPartner = (line, partner) => {
    const target = document.querySelector(`[data-match-line-id="${partner.match_line_id}"] line`)
    if (!target) return
    scrollTo(centreOf(target), { smooth: true, pageNumber: partner.page_number })
    setHighlightedLine(partner.match_line_id)
    window.setTimeout(() => setHighlightedLine(current => (current === partner.match_line_id ? null : current)), 1500)
  }

  const stopCalibrating = () => {
    setCalibratingPage(null)
    setCalibratePoints([])
  }
  const cancelCurb = () => {
    setDrawingCurb(false)
    setCurbPage(null)
    setCurbPoints([])
  }
  const cancelStrip = () => {
    setStripPage(null)
    setStripPoints([])
  }

  const stopMeasuring = () => {
    setMeasuring(false)
    setArrowDraft(null)
  }

  const stopTracing = () => {
    setTracing(null)
    setCornerDraft(null)
  }
  // Leaves whatever is being drawn, placed or measured, for another tool to start
  const leaveModes = () => {
    stopCalibrating()
    cancelStrip()
    cancelCurb()
    stopMeasuring()
    stopTracing()
    laying.stop()
    setActiveShape(null)
    setPlacing(null)
  }

  // The selected flags' outline, drawn on their page
  const startTracing = () => {
    const page = pageOf(selectedFlags[0]?.pir_page_id)
    if (page?.scale_px_per_ft == null) {
      setActionError(`Page ${page?.page_number ?? ''}: ${NO_SCALE_REASON}`)
      return
    }
    leaveModes()
    setBundling(false)
    setArrows([])
    setTraced(null)
    setActionError(null)
    setTracing({ pageId: page.pir_page_id, flagIds: selectedFlags.map(flag => flag.id), points: [], arcs: {} })
  }
  const traceOutline = tracing?.points.length > 0 ? outlineOf(tracing.points, tracing.arcs) : null
  const addCorner = (corner) => setTracing(current => current && { ...current, points: [...current.points, corner] })
  // A corner clicked: the first, or one with a flag's corner at both ends of its side, stands; else its length is asked for
  const traceCorner = (page, { point, snapped }, at) => {
    if (cornerDraft) return
    const from = tracing.points.at(-1)
    if (tracing.points.length >= MAX_VERTICES) {
      setToast(`An outline takes at most ${MAX_VERTICES} corners.`)
    } else if (!from || (snapped && from.snapped)) addCorner({ ...point, snapped })
    else setCornerDraft({ point: { ...point, snapped }, at, drawn: drawnFeet({ from, to: point }, page.scale_px_per_ft) })
  }
  // The length measured: the corner moves along its side to it; left as drawn, it stays where it was clicked
  const measureCorner = (feet) => {
    const { point, drawn } = cornerDraft
    const from = tracing.points.at(-1)
    const scale = pageOf(tracing.pageId).scale_px_per_ft
    const length = Math.hypot(point.x - from.x, point.y - from.y)
    const reach = (feet * scale) / length
    addCorner(feet === drawn ? point
      : { x: from.x + (point.x - from.x) * reach, y: from.y + (point.y - from.y) * reach, snapped: false })
    setCornerDraft(null)
  }
  const changeTrace = (outline) => setTracing(current => current && {
    ...current,
    points: outline.vertices.map((vertex, index) => {
      const before = current.points[index]
      return { ...vertex, snapped: before.snapped && Math.hypot(vertex.x - before.x, vertex.y - before.y) < 0.001 }
    }),
    arcs: Object.fromEntries(outline.segments.flatMap(({ bulge }, index) => (bulge ? [[index, bulge]] : []))),
  })
  const undoCorner = () => setTracing(current => {
    const points = current.points.slice(0, -1)
    return { ...current, points, arcs: Object.fromEntries(Object.entries(current.arcs).filter(([side]) => Number(side) < points.length - 1)) }
  })
  const finishTracing = () => {
    if (cornerDraft) return
    if (tracing.points.length < 3) {
      setToast(FEW_CORNERS)
      return
    }
    const problem = outlineProblem(traceOutline, pageOf(tracing.pageId).scale_px_per_ft)
    setActionError(problem)
    if (problem) return
    setTraced({ pageId: tracing.pageId, flagIds: tracing.flagIds, outline: traceOutline })
    setSelectedIds(tracing.flagIds)
    stopTracing()
    setBundling(true)
  }
  // A bundle's outline changed on the page: shown at once, saved, put back when refused
  const changeOutline = async (id, outline) => {
    const before = measurements[id]
    const put = (bundle) => setMeasurements(current => ({ ...current, [id]: bundle }))
    setActionError(null)
    setOutlineBusy(true)
    outlineEdits.current += 1
    put({ ...before, outer_dimensions: outline })
    try {
      put(await updateMeasurement(id, outlineBody(outline)))
      setOutlineRound(round => round + 1)
      await refreshFlags()
    } catch (err) {
      put(before)
      setActionError(`Couldn't change bundle M${numbers[id] ?? '?'}'s outline: ${err.message}`)
    }
    setOutlineBusy(false)
  }
  const outlineOn = (id) => (isPolygon(measurements[id]) ? {
    outline: measurements[id].outer_dimensions, stale: measurements[id].needs_remeasure, frozen: measurements[id].frozen,
  } : {})
  const selectedPageId = selectedFlags[0]?.pir_page_id
  // A drawn outline is kept while the flags it was drawn for are the ones selected
  const drawnFor = traced && traced.flagIds.length === selectedIds.length && traced.flagIds.every(id => selectedIds.includes(id))
    ? traced.outline : null

  const addCurbPoint = (page, point, same) => {
    if (curbPage && curbPage !== page.pir_page_id) {
      setActionError('A curb is drawn on one page: finish this one first.')
      return
    }
    if (page.scale_px_per_ft == null) {
      setActionError(`Set the scale of page ${page.page_number} to draw curbs on it.`)
      return
    }
    setCurbPage(page.pir_page_id)
    setCurbPoints(current => withPoint(current, point, same))
  }

  const finishCurb = async () => {
    if (!drawingCurb || curbBusy) return
    if (curbPoints.length < 2 || !curbPage) {
      setActionError('A curb takes two points or more.')
      return
    }
    setCurbBusy(true)
    setActionError(null)
    try {
      const points = curbPoints.map(({ x, y }) => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }))
      const created = await createSegment(curbPage, { segment_type: curbType, points, pay_item_id: curbPayItem ?? null })
      setSegments(current => [...current, created])
      cancelCurb()
      openSegment(created.segment_id)
      setToast('Curb drawn.')
    } catch (err) {
      setActionError(`Couldn't save the curb: ${err.message}`)
    } finally {
      setCurbBusy(false)
    }
  }

  // A DWU dragged or turned on the canvas: shown at once, saved, put back when refused
  const changeFeature = async (id, changes) => {
    const before = features.find(feature => feature.feature_id === id)
    if (!before) return
    const replace = (next) => setFeatures(current => current.map(f => (f.feature_id === id ? next : f)))
    setActionError(null)
    replace({ ...before, ...changes })
    try {
      replace(await updateFeature(id, changes))
    } catch (err) {
      replace(before)
      setActionError(`Couldn't ${'rotation' in changes ? 'turn' : 'move'} the DWU: ${err.message}`)
    }
  }

  const replaceFlag = (saved) => setFlags(current => current.map(flag => (flag.id === saved.id ? saved : flag)))
  // A flag saved in its panel (or created): replaced in the list, and the one the next new flag inherits from
  const savedFlag = (saved) => {
    // Dimensions typed in the panel are the quadrant's own again: nothing to reset to
    const before = flags.find(flag => flag.id === saved.id)
    if (reshaped[saved.id] && JSON.stringify(before?.dimensions) !== JSON.stringify(saved.dimensions)) {
      setReshaped(({ [saved.id]: _, ...rest }) => rest)
    }
    replaceFlag(saved)
    remember(saved)
  }

  // A template applied to the selected flags, all in one go or none (a refusal names the flag). The selection stays, for the
  // next action
  const runTemplate = async (template) => {
    const targets = [...selectedFlags].sort((a, b) => (
      (pageOf(a.pir_page_id)?.page_number ?? 0) - (pageOf(b.pir_page_id)?.page_number ?? 0) || a.display_order - b.display_order))
    if (targets.length === 0) return
    if (targets.length > MAX_TEMPLATE_FLAGS) {
      setActionError(`A template applies to at most ${MAX_TEMPLATE_FLAGS} flags at once: select fewer.`)
      return
    }
    setActionError(null)
    setApplying(true)
    try {
      const saved = new Map((await updateFlags(pir.id, targets.map(flag => flag.id), template.patch)).map(flag => [flag.id, flag]))
      setFlags(current => current.map(flag => saved.get(flag.id) ?? flag))
      remember(saved.get(targets.at(-1).id))
      setTemplateRound(round => round + 1)
      setToast(`${template.name} applied to ${targets.length} flag${targets.length === 1 ? '' : 's'}.`)
      // A bundled flag's change moves its bundle's figures: read the flags again
      if (targets.some(flag => flag.bundled)) refreshFlags()
    } catch (err) {
      setActionError(`Couldn't apply ${template.name}: ${err.message.replace(/\.$/, '')}. No flag was changed.`)
    }
    setApplying(false)
  }
  const openTemplates = (open) => {
    setTemplatesOpen(open)
    if (open) savedTemplates.load()
  }
  const saveTemplate = async (values) => {
    const { template } = templateForm
    setTemplateForm({ template, busy: true, error: null })
    try {
      const saved = await (template ? savedTemplates.update(template.id, values) : savedTemplates.create(values))
      setTemplateForm(null)
      setToast(`Template ${saved.name} saved.`)
    } catch (err) {
      setTemplateForm({ template, busy: false, error: err.message })
    }
  }
  const deleteTemplate = async () => {
    const { template } = deletingTemplate
    setDeletingTemplate({ template, busy: true, error: null })
    try {
      await savedTemplates.remove(template.id)
      setDeletingTemplate(null)
      setToast(`Template ${template.name} deleted.`)
    } catch (err) {
      setDeletingTemplate({ template, busy: false, error: err.message })
    }
  }
  const startLaying = (tool) => {
    if (laying.tool === tool) {
      laying.stop()
      return
    }
    leaveModes()
    setActionError(null)
    savedTemplates.load()
    laying.start(tool)
  }
  const clearSelection = () => {
    setSelectedIds([])
    setAnchorId(null)
  }

  const startStrip = (page) => {
    leaveModes()
    setActionError(null)
    setStripPoints([])
    setStripPage(page.pir_page_id)
  }

  const finishStrip = async () => {
    if (!drawingStrip || stripBusy) return
    const points = stripPoints.map(({ x, y }) => ({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 }))
    const problem = stripProblem(points)
    if (problem) {
      setActionError(problem)
      return
    }
    setStripBusy(true)
    setActionError(null)
    try {
      const pageId = stripPage
      const { data } = await putSidewalkStrip(pageId, points)
      const marked = new Set(data.flipped.map(flag => flag.id))
      setFlags(current => current.map(flag => (marked.has(flag.id)
        ? { ...flag, surveyed_is_assessable: false, surveyed_non_assessable_reason: 'outside_property_line' }
        : flag)))
      setStrips(current => ({ ...current, [pageId]: data.points }))
      setHiddenStrips(current => current.filter(id => id !== pageId))
      cancelStrip()
      setToast(stripSavedText(data.flipped.length, data.outside_claimed.length))
    } catch (err) {
      setActionError(`Couldn't save the sidewalk strip: ${err.message}`)
    } finally {
      setStripBusy(false)
    }
  }

  const clearStrip = async () => {
    const { pageId } = clearing
    setStripBusy(true)
    try {
      await putSidewalkStrip(pageId, null)
    } catch (err) {
      setClearing({ pageId, error: err.message })
      setStripBusy(false)
      return
    }
    const left = flags.filter(flag => flag.pir_page_id === pageId
      && flag.surveyed_non_assessable_reason === 'outside_property_line').length
    setStrips(current => ({ ...current, [pageId]: null }))
    setClearing(null)
    setStripBusy(false)
    setToast(left > 0
      ? `Sidewalk strip cleared. ${left} flag${left === 1 ? '' : 's'} it marked stay${left === 1 ? 's' : ''} non-assessable: open the flag editor to revert each.`
      : 'Sidewalk strip cleared.')
  }

  // An added flag, of the classification picked
  const addFlag = async (classification) => {
    const { page, point } = placing
    setPlacing(current => ({ ...current, busy: true }))
    try {
      const created = await createFlagOnPage(page.pir_page_id, addedFlagValues(classification, point, flags))
      setFlags(current => [...current, created])
      setSelectedId(created.id)
      setToast(awaitsConfirmation(created)
        ? `Flag #${created.display_order} added: it waits for an OE or an RE to confirm it.` : `Flag #${created.display_order} added.`)
    } catch (err) {
      setActionError(`Couldn't add the flag: ${err.message}`)
    }
    setPlacing(null)
  }

  // A cover; one with a size on a flag comes off it, so the flags are read again
  const addCover = async (type, size) => {
    const { page, point, flag } = placing
    setPlacing(current => ({ ...current, busy: true }))
    try {
      const created = await createFeature(page.pir_page_id, newCoverValues(type, point, flag, size))
      setFeatures(current => [...current, created])
      openFeature(created.feature_id)
      if (created.area_impact === 'subtract') await refreshFlags()
      setToast('Cover placed.')
    } catch (err) {
      setActionError(`Couldn't place the cover: ${err.message}`)
    }
    setPlacing(null)
  }

  const confirmAdded = async (flag) => {
    setActionError(null)
    setConfirmingFlag(flag.id)
    try {
      replaceFlag(await confirmFlag(flag.id))
      setToast(`Flag #${flag.display_order} confirmed: it bills from now on.`)
    } catch (err) {
      setActionError(`Couldn't confirm flag #${flag.display_order}: ${err.message}`)
    }
    setConfirmingFlag(null)
  }

  // An arrow drawn: refused when it can't join the others, else its feet are asked for
  const drawArrow = (page, ends, at) => {
    const problem = page.scale_px_per_ft == null ? `Page ${page.page_number}: ${NO_SCALE_REASON}`
      : arrowProblem(arrows, { ...ends, pageId: page.pir_page_id })
    setActionError(problem)
    if (!problem) setArrowDraft({ page, ...ends, at })
  }

  const place = async (page, point, clicked) => {
    if (!canDraw || !activeShape) return
    if (page.scale_px_per_ft == null) {
      setActionError(`Page ${page.page_number}: ${NO_SCALE_REASON}`)
      return
    }
    setActionError(null)
    if (activeShape === 'add' || activeShape === 'cover') {
      const { flag } = clicked
      if (activeShape === 'cover' && flag?.claimed_by_idr_id) setActionError(`Flag #${flag.display_order} ${COVER_CLAIMED}`)
      else setPlacing({ kind: activeShape, page, point, at: { x: clicked.x, y: clicked.y }, flag, busy: false })
      return
    }
    if (activeShape === 'dwu') {
      try {
        const created = await createFeature(page.pir_page_id, newDwuValues(point))
        setFeatures(current => [...current, created])
        openFeature(created.feature_id)
        setToast("DWU placed: 2' × 4'. Resize or turn it in the panel.")
      } catch (err) {
        setActionError(`Couldn't place the DWU: ${err.message}`)
      }
      return
    }
    try {
      const created = await createFlagOnPage(page.pir_page_id, newFlagValues(activeShape, point, flags,
        lastSaved ?? (flags.length === 0 ? firstFlagSeed(userId) : null)))
      setFlags(current => [...current, created])
      remember(created)
      setSelectedId(created.id)
    } catch (err) {
      setActionError(`Couldn't add the flag: ${err.message}`)
    }
  }

  const move = async (id, at) => {
    const before = flags.find(flag => flag.id === id)
    setActionError(null)
    replaceFlag({ ...before, sketch_x: at.x, sketch_y: at.y })
    try {
      replaceFlag(await updateFlag(id, { sketch_x: at.x, sketch_y: at.y }))
    } catch (err) {
      replaceFlag(before)
      setActionError(`Couldn't move flag #${before.display_order}: ${err.message}`)
    }
  }

  // A corner quadrant reshaped by a handle: shown at once, saved (its dimensions and its centre, C as it was), put back
  // when refused; its shape before the first drag is kept for "Reset to auto"
  const reshapeQuadrant = async (id, changes) => {
    const before = flags.find(flag => flag.id === id)
    if (!before) return
    setActionError(null)
    replaceFlag({ ...before, ...changes })
    try {
      replaceFlag(await updateFlag(id, changes))
      setReshaped(current => (current[id] ? current : {
        ...current, [id]: { dimensions: before.dimensions, sketch_x: before.sketch_x, sketch_y: before.sketch_y },
      }))
      setTemplateRound(round => round + 1)
    } catch (err) {
      replaceFlag(before)
      setActionError(`Couldn't reshape flag #${before.display_order}: ${err.message}`)
    }
  }
  const resetQuadrant = async (flag) => {
    const original = reshaped[flag.id]
    if (!original) return
    setActionError(null)
    try {
      replaceFlag(await updateFlag(flag.id, original))
      setReshaped(({ [flag.id]: _, ...rest }) => rest)
      setTemplateRound(round => round + 1)
      setToast(`Flag #${flag.display_order} is back to its typed measurements.`)
    } catch (err) {
      setActionError(`Couldn't reset flag #${flag.display_order}: ${err.message}`)
    }
  }

  const remove = async (flag) => {
    setActionError(null)
    try {
      await deleteFlag(flag.id)
    } catch (err) {
      setActionError(`Couldn't delete flag #${flag.display_order}: ${err.message}`)
      return
    }
    setFlags(current => current.filter(found => found.id !== flag.id))
    setSelectedIds(current => current.filter(id => id !== flag.id))
    setToast(`Flag #${flag.display_order} deleted.`)
  }

  const startCurb = () => {
    leaveModes()
    setActionError(null)
    setDrawingCurb(true)
  }

  const anyMode = calibrating || drawingStrip || drawingCurb || measuring || Boolean(tracing) || Boolean(laying.tool)

  // Esc leaves a drawing mode or disarms the shape; Enter finishes a strip or a curb; Delete removes the selected flag;
  // T opens the template menu; R, A and C start Row, Area and a curb; ? lists the keys; [ ] and 1-9 scroll between pages
  useEffect(() => {
    const onKeyDown = (e) => {
      if (typingIn(e)) return
      const dialogOpen = Boolean(document.querySelector('[role="dialog"]'))
      if (drawingStrip && (e.key === 'Escape' || e.key === 'Enter')) {
        e.preventDefault()
        if (e.key === 'Escape') cancelStrip()
        else finishStrip()
        return
      }
      if (tracing && (e.key === 'Escape' || e.key === 'Enter')) {
        if (dialogOpen) return
        e.preventDefault()
        if (e.key === 'Escape') stopTracing()
        else finishTracing()
        return
      }
      if (laying.drawing && (e.key === 'Escape' || (e.key === 'Enter' && laying.tool === 'area'))) {
        e.preventDefault()
        if (e.key === 'Escape') laying.stop()
        else laying.finish()
        return
      }
      if (drawingCurb && (e.key === 'Escape' || e.key === 'Enter')) {
        e.preventDefault()
        if (e.key === 'Escape') cancelCurb()
        else finishCurb()
        return
      }
      if (e.key === 'Escape') {
        // One thing at a time: calibrating, then an armed shape, then the selection
        if (calibrating) stopCalibrating()
        else if (measuring) stopMeasuring()
        else if (activeShape) setActiveShape(null)
        else if (!dialogOpen && selectedIds.length > 0) clearSelection()
      } else if (e.key === 'Delete' && writer && selected && !calibrating && !dialogOpen) {
        e.preventDefault()
        remove(selected)
      } else if (e.key.toLowerCase() === 't' && writer && !anyMode && !applying && !dialogOpen) {
        e.preventDefault()
        if (selectedFlags.length === 0) setToast(TEMPLATE_NO_SELECTION)
        else openTemplates(true)
      } else if (e.key === '?' && !dialogOpen) {
        e.preventDefault()
        setHelpOpen(open => !open)
      } else if (/^[rac]$/i.test(e.key) && canDraw && !anyMode && !curbBusy && !applying && !dialogOpen
        && !document.querySelector('[role="menu"]')) {
        e.preventDefault()
        setHelpOpen(false)
        const key = e.key.toLowerCase()
        if (key === 'c') startCurb()
        else startLaying(key === 'r' ? 'row' : 'area')
      } else if (!dialogOpen && pages.length > 0) {
        const current = shown.current ?? 1
        if (e.key === '[' && current > 1) scrollToPage(current - 1)
        else if (e.key === ']' && current < pages.length) scrollToPage(current + 1)
        else if (/^[1-9]$/.test(e.key) && Number(e.key) <= pages.length) scrollToPage(Number(e.key))
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  const pick = (flag, pageNumber) => {
    if (pageNumber) scrollToPage(pageNumber)
    setSelectedId(flag.id)
  }

  const linesOn = (page) => matchLines
    .filter(line => line.pir_page_id === page.pir_page_id)
    .map(line => {
      const partner = partnerOf(line, matchLines)
      return { line, partner, caption: matchLineCaption(line, partner) }
    })

  const bundleReason = !canBundle ? (selectedFlags.length < 2 ? BUNDLE_SELECT : bundleBar) : undefined
  const waiting = flags.filter(awaitsConfirmation).map(flag => ({ flag, pageNumber: pageOf(flag.pir_page_id)?.page_number ?? null }))

  const curbPickers = {
    type: curbType, onType: setCurbType, payItemId: curbPayItem ?? null, onPayItem: setCurbPayItem, lfItems,
  }
  const measureBar = (
    <MeasureBar arrows={arrows} count={selectedFlags.length} canBundle={canBundle}
      bundleReason={selectedFlags.length < 2 ? BUNDLE_SELECT : bundleBar}
      onUndo={() => setArrows(current => current.slice(0, -1))}
      onClear={() => setArrows([])}
      onBundle={() => { stopMeasuring(); setBundling(true) }}
      onDone={() => { stopMeasuring(); setArrows([]) }} />
  )

  return (
    <>
      <div ref={toolbarRef} data-testid="sketch-toolbar" className="sticky top-0 z-20 -mx-2 mb-4 space-y-1.5 bg-white px-2 py-2 shadow-sm">
        <div data-testid="toolbar-tools" className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
            <ShapeToolbar
              activeShape={activeShape}
              onPick={(shape) => { leaveModes(); setActiveShape(shape) }}
              disabled={!canDraw || anyMode}
              dwu={writer}
              office={office}
            >
              {writer && [['row', 'Row', Rows3, 'Row (R): drag along a row to add flags edge to edge'],
                ['area', 'Area', Grid3x3, 'Area (A): draw an area to cut it into flags of equal size']].map(([tool, label, Icon, title]) => (
                  <button key={tool} type="button" aria-pressed={laying.tool === tool} disabled={!canDraw || (anyMode && laying.tool !== tool)}
                    title={title} onClick={() => startLaying(tool)}
                    className={`${TOOL_BUTTON} ${laying.tool === tool ? 'ring-2 ring-sky-600' : ''}`}>
                    <Icon className="h-4 w-4 text-sky-700" />
                    <span>{label}</span>
                  </button>
              ))}
            </ShapeToolbar>
            <CurbControl {...curbPickers} drawing={drawingCurb} busy={curbBusy}
              canDraw={canDraw && !(anyMode && !drawingCurb)}
              disabledReason={!writer ? CURB_NO_ROLE : CURB_NO_SCALE} onStart={startCurb} />
            {bundleWriter && (
              <button type="button" aria-pressed={measuring} disabled={!canDraw || (anyMode && !measuring)}
                title="Drag arrows from corner to corner and type what you measured: they make a bundle's outline"
                onClick={() => {
                  if (measuring) stopMeasuring()
                  else {
                    leaveModes()
                    setActionError(null)
                    setMeasuring(true)
                  }
                }}
                className={`${TOOL_BUTTON} ${measuring ? 'ring-2 ring-rose-600' : ''}`}>
                <MoveDiagonal className="h-4 w-4 text-rose-700" />
                <span>Measure</span>
              </button>
            )}
            {AUTO_DETECT_ENABLED && <ComingButton icon={Sparkles} label="Auto-detect with AI" tooltip={AI_DETECT_TOOLTIP} />}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ModeSwitch mode={office ? 'office' : 'field'}
              onMode={(mode) => { storeMode(userId, mode); setPickedMode(mode); if (mode === 'field') cancelStrip() }} />
            <ShortcutsHelp open={helpOpen} onOpen={setHelpOpen} />
          </div>
        </div>
        {/* The second row, always there for a writer so nothing moves when flags are selected: the tool in use, else the selection */}
        {writer && (
          <div data-testid="toolbar-selection" className="flex min-h-9 items-center">
            {drawingCurb ? <CurbBar {...curbPickers} points={curbPoints} busy={curbBusy} onFinish={finishCurb} onCancel={cancelCurb} />
              : measuring ? measureBar
                : tracing ? (
                  <OutlineBar count={tracing.points.length}
                    area={traceOutline && tracing.points.length >= 3 ? outlineArea(traceOutline, pageOf(tracing.pageId).scale_px_per_ft) : null}
                    onUndo={undoCorner} onFinish={finishTracing} onCancel={stopTracing} />
                ) : laying.drawing ? (
                  <LayBar tool={laying.tool} count={laying.corners} onUndo={laying.undo} onFinish={laying.finish} onCancel={laying.stop} />
                ) : selectedFlags.length === 0 ? (
                  <p className="text-sm text-gray-500">{scaledPages.length === 0 ? NO_SCALE_REASON : SELECT_HINT}</p>
                ) : (
                  <TemplateMenu
                    count={selectedFlags.length}
                    countText={selectionText(selectedFlags.length,
                      selectedFlags.filter(flag => pageOf(flag.pir_page_id)?.page_number === pageInView).length, pages.length)}
                    disabled={anyMode}
                    busy={applying}
                    open={templatesOpen}
                    onOpen={openTemplates}
                    saved={savedTemplates.saved}
                    savedError={savedTemplates.error}
                    saveProblem={!selected ? SAVE_ONE_FLAG : selected.shape === 'corner_quadrant' ? SAVE_QUADRANT : null}
                    onApply={runTemplate}
                    onSave={() => setTemplateForm({ template: null, busy: false, error: null })}
                    onEdit={(template) => setTemplateForm({ template, busy: false, error: null })}
                    onDelete={(template) => setDeletingTemplate({ template, busy: false, error: null })}
                    onClear={clearSelection}
                  >
                    {bundleWriter && (
                      <>
                        <span title={bundleReason} className="inline-flex">
                          <button type="button" onClick={() => setBundling(true)} disabled={!canBundle} title={bundleReason}
                            className={TOOL_BUTTON}>
                            <Combine className="h-4 w-4 text-violet-600" />
                            <span>Bundle flags{selectedFlags.length >= 2 ? ` (${selectedFlags.length})` : ''}</span>
                          </button>
                        </span>
                        <span title={bundleReason ?? DRAW_TITLE} className="inline-flex">
                          <button type="button" disabled={!canBundle || anyMode} title={bundleReason ?? DRAW_TITLE}
                            onClick={startTracing} className={TOOL_BUTTON}>
                            <PenTool className="h-4 w-4 text-violet-600" />
                            <span>Draw outline</span>
                          </button>
                        </span>
                      </>
                    )}
                  </TemplateMenu>
                )}
          </div>
        )}
        {/* Arrows left from Measure once it is off: they still make an outline, beside the selection's own tools */}
        {!measuring && arrows.length > 0 && measureBar}
      </div>

      {office && !loading && (
        <AddedFlagsQueue rows={waiting} canConfirm={bundleWriter} busyId={confirmingFlag} onShow={(flag, number) => pick(flag, number)}
          onConfirm={confirmAdded} />
      )}

      {actionError && <p role="alert" className="text-sm text-red-600 mb-4">{actionError}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-6">
        <div className="min-w-0">
        <div ref={stackRef} data-testid="page-stack" className="space-y-8">
          {pages.map(page => {
            const pageId = page.pir_page_id
            const onIt = (item) => item.pir_page_id === pageId
            const pageFlags = flags.filter(onIt)
            const strip = strips[pageId] ?? null
            const stripHere = stripPage === pageId
            const calibratingHere = calibratingPage === pageId
            const scaled = page.scale_px_per_ft != null
            return (
              <section key={pageId} ref={element => { blocks.current[page.page_number] = element }}
                data-page-number={page.page_number} aria-label={`Page ${page.page_number}`} className="scroll-mt-24">
                <div data-testid={`page-header-${page.page_number}`}
                  className="mb-2 flex flex-wrap items-center gap-2 border-b border-gray-200 pb-2">
                  <span className="text-sm font-semibold text-gray-900 tabular-nums">Page {page.page_number} of {pages.length}</span>
                  <span className="text-sm text-gray-500">Scale: {scaleText(page.scale_px_per_ft)}</span>
                  <span className="flex-1" />
                  <button type="button" onClick={() => onRotate?.(page)} disabled={pageBusy || !writer}
                    aria-label={`Rotate page ${page.page_number}`} className={TOOL_BUTTON}>
                    <RotateCw className="h-4 w-4" /><span>Rotate</span>
                  </button>
                  <button type="button" onClick={() => onSetScale?.(page)} disabled={pageBusy || !writer}
                    aria-label={`Set the scale of page ${page.page_number}`} className={TOOL_BUTTON}>
                    <Ruler className="h-4 w-4" /><span>Set scale</span>
                  </button>
                  <CalibrateControl
                    page={page}
                    active={calibratingHere}
                    points={calibratingHere ? calibratePoints : []}
                    disabled={!writer || drawingStrip || drawingCurb || measuring || Boolean(tracing) || Boolean(laying.tool) || (calibrating && !calibratingHere)}
                    onToggle={() => {
                      if (calibratingHere) stopCalibrating()
                      else {
                        leaveModes()
                        setCalibratingPage(pageId)
                      }
                    }}
                    onCancel={stopCalibrating}
                    onDone={(saved) => {
                      stopCalibrating()
                      onPageSaved(saved)
                    }}
                  />
                  {office && <StripControl
                    strip={strip}
                    drawing={stripHere}
                    points={stripHere ? stripPoints : []}
                    wouldFlip={stripHere ? wouldFlip.length : 0}
                    frontageFt={strip ? stripFrontageFt(strip, page.scale_px_per_ft) : null}
                    canDraw={stripWriter && scaled && !(anyMode && !stripHere)}
                    disabledReason={!stripWriter ? STRIP_NO_ROLE : STRIP_NO_SCALE}
                    busy={stripBusy}
                    shown={!hiddenStrips.includes(pageId)}
                    onStart={() => startStrip(page)}
                    onFinish={finishStrip}
                    onCancel={cancelStrip}
                    onClear={() => setClearing({ pageId, error: null })}
                    onToggleShown={() => setHiddenStrips(current => (current.includes(pageId)
                      ? current.filter(id => id !== pageId) : [...current, pageId]))}
                  />}
                </div>
                {/* A page zoomed past the column scrolls sideways in here; the window scrolls down */}
                <div className="overflow-x-auto overflow-y-hidden">
                <SketchCanvas
                  page={page}
                  zoom={zoom}
                  office={office}
                  measuring={measuring}
                  arrows={arrows.filter(arrow => arrow.pageId === pageId)}
                  onArrow={(ends, at) => drawArrow(page, ends, at)}
                  {...laying.canvas(page)}
                  tracing={tracing?.pageId === pageId}
                  traceOutline={tracing?.pageId === pageId ? traceOutline : null}
                  onTracePoint={(corner, at) => traceCorner(page, corner, at)}
                  onTraceChange={changeTrace}
                  onTraceFinish={finishTracing}
                  onChangeOutline={bundleWriter && writer && !outlineBusy ? changeOutline : undefined}
                  onOutlineRefused={(problem) => setActionError(`The outline stays as it was: ${problem}`)}
                  flags={pageFlags}
                  areas={areas}
                  features={features.filter(onIt)}
                  segments={segments.filter(onIt)}
                  selectedId={selected?.id ?? null}
                  selectedIds={selectedIds}
                  bundles={Object.entries(numbers).map(([id, number]) => ({
                    id, number, flagIds: pageFlags.filter(flag => flag.bundled && flag.measurement_id === id).map(flag => flag.id),
                    ...outlineOn(id),
                  })).filter(bundle => bundle.flagIds.length > 0)}
                  selectedBundleId={selectedBundle}
                  selectedSegmentId={pickedSegment?.segment_id ?? null}
                  drawingCurb={drawingCurb && (curbPage === null || curbPage === pageId)}
                  curbPoints={curbPage === pageId ? curbPoints : []}
                  onCurbPoint={(point, same) => addCurbPoint(page, point, same)}
                  onCurbFinish={finishCurb}
                  onToggleSelect={toggleSelected}
                  onRangeSelect={rangeSelect}
                  onSelectBundle={bundleWriter ? openBundle : undefined}
                  onSelectSegment={openSegment}
                  selectedFeatureId={(pickedDwu ?? pickedCover)?.feature_id ?? null}
                  onSelectFeature={openFeature}
                  onChangeFeature={writer ? changeFeature : undefined}
                  activeShape={canDraw && scaled ? activeShape : null}
                  calibrating={calibratingHere}
                  calibratePoints={calibratingHere ? calibratePoints : []}
                  writer={writer}
                  onPlace={(point, clicked) => place(page, point, clicked)}
                  onSelect={setSelectedId}
                  onMove={move}
                  onReshapeQuadrant={writer ? reshapeQuadrant : undefined}
                  onReshapeRefused={setActionError}
                  onCalibratePoint={(point) => setCalibratePoints(current => (current.length < 2 ? [...current, point] : current))}
                  strip={strip}
                  stripShown={office && !hiddenStrips.includes(pageId)}
                  drawingStrip={stripHere}
                  stripPoints={stripHere ? stripPoints : []}
                  tintedIds={stripHere ? wouldFlip.map(flag => flag.id) : []}
                  onStripPoint={(point, same) => setStripPoints(current => withPoint(current, point, same))}
                  onStripFinish={finishStrip}
                  matchLines={linesOn(page)}
                  highlightedLineId={highlightedLine}
                  onMatchLineClick={goToPartner}
                  onOpenIdr={onOpenIdr}
                  onImageError={onImageError}
                />
                </div>
              </section>
            )
          })}
        </div>
        <ZoomControls zoom={zoom} onZoomIn={zoomIn} onZoomOut={zoomOut} onFit={fit} onReset={reset} />
        </div>
        <div data-testid="sketch-panel"
          className="rounded-lg border border-gray-200 p-4 self-start bg-white lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-6">
              <div role="status" aria-label="Loading flags" className="animate-spin rounded-full h-8 w-8 border-b-2 border-construction-600"></div>
            </div>
          ) : loadError ? (
            <div className="text-center">
              <p className="text-red-600 mb-4">Couldn't load the flags: {loadError}</p>
              <button type="button" onClick={() => setAttempt(a => a + 1)} className="btn-primary">Retry</button>
            </div>
          ) : selectedBundle && bundleWriter ? (
            <BundlePanel
              key={`${selectedBundle}:${outlineRound}`}
              measurementId={selectedBundle}
              number={numbers[selectedBundle] ?? '?'}
              flags={flags}
              office={office}
              scale={pageOf(flags.find(flag => flag.measurement_id === selectedBundle)?.pir_page_id)?.scale_px_per_ft ?? null}
              onChanged={(saved) => { outlineEdits.current += 1; setMeasurements(current => ({ ...current, [saved.measurement_id]: saved })); refreshFlags() }}
              onUnbundled={() => refreshFlags(() => {
                setSelectedBundle(null)
                setToast('Bundle broken up: each flag measured on its own again.')
              })}
            />
          ) : pickedDwu ? (
            <DwuPanel
              key={`${pickedDwu.feature_id}:${pickedDwu.rotation}:${pickedDwu.updated_at}`}
              feature={pickedDwu}
              sfItems={sfItems}
              writer={writer}
              onSaved={saved => setFeatures(current => current.map(f => (f.feature_id === saved.feature_id ? saved : f)))}
              onDeleted={gone => {
                setFeatures(current => current.filter(f => f.feature_id !== gone.feature_id))
                setSelectedFeature(null)
                setToast('DWU deleted.')
              }}
            />
          ) : pickedCover ? (
            <CoverPanel
              key={`${pickedCover.feature_id}:${pickedCover.updated_at}`}
              feature={pickedCover}
              flag={flags.find(flag => flag.id === pickedCover.flag_id) ?? null}
              writer={writer}
              onSaved={saved => {
                setFeatures(current => current.map(f => (f.feature_id === saved.feature_id ? saved : f)))
                refreshFlags()
              }}
              onDeleted={gone => {
                setFeatures(current => current.filter(f => f.feature_id !== gone.feature_id))
                setSelectedFeature(null)
                refreshFlags()
                setToast('Cover deleted.')
              }}
            />
          ) : pickedSegment ? (
            <SegmentPanel
              key={pickedSegment.segment_id}
              segment={pickedSegment}
              lfItems={lfItems}
              writer={writer}
              onSaved={saved => setSegments(current => current.map(s => (s.segment_id === saved.segment_id ? saved : s)))}
              onDeleted={gone => {
                setSegments(current => current.filter(s => s.segment_id !== gone.segment_id))
                setSelectedSegment(null)
                setToast('Curb deleted.')
              }}
            />
          ) : selected ? (
            <>
              {selected.bundled && (
                <p className="mb-3 rounded-md bg-violet-50 px-2 py-1.5 text-sm text-violet-800" data-testid="flag-bundle-line">
                  {bundleWriter ? (
                    <>
                      In bundle M{numbers[selected.measurement_id] ?? '?'}{' '}
                      <button type="button" onClick={() => openBundle(selected.measurement_id)}
                        className="font-medium underline">Open bundle</button>
                    </>
                  ) : BUNDLE_LINE_READER}
                </p>
              )}
              {reshaped[selected.id] && writer && (
                <p className="mb-3 rounded-md bg-amber-50 px-2 py-1.5 text-sm text-amber-900" data-testid="cq-reshaped-line">
                  Reshaped on the sketch.{' '}
                  <button type="button" onClick={() => resetQuadrant(selected)} className="font-medium underline">
                    Reset to auto
                  </button>
                </p>
              )}
              <FlagPanel
                key={`${selected.id}:${templateRound}`}
                flag={selected}
                contractItems={contractItems}
                writer={writer}
                onSaved={savedFlag}
                onDelete={remove}
                onOpenIdr={onOpenIdr}
                office={office}
                canOverride={bundleWriter}
                stripShare={stripShareOf(selected)}
                onConfirm={confirmAdded}
              />
            </>
          ) : selectedFlags.length >= 2 ? (
            <p className="text-sm text-gray-700" data-testid="multi-selection">
              {selectedFlags.length} flags selected ({selectedFlags.map(flag => `#${flag.display_order}`).join(', ')}).
              {bundleWriter ? (canBundle ? ' Bundle them from the toolbar.' : ` ${bundleBar}.`) : ''}
            </p>
          ) : (
            <p className="text-sm text-gray-600">{writer ? PANEL_EMPTY_WRITER_TEXT : PANEL_EMPTY_TEXT}</p>
          )}
        </div>
      </div>

      {!loading && !loadError && (
        <>
          <FlagsFallbackList flags={flags} pages={pages} contractItems={contractItems} selectedId={selected?.id ?? null} onPick={pick}
            numbers={numbers} office={office} />
          <SegmentsTable segments={segments} pages={pages} contractItems={contractItems} writer={writer}
            onSaved={saved => setSegments(current => current.map(s => (s.segment_id === saved.segment_id ? saved : s)))} />
        </>
      )}

      {bundling && (
        <BundleModal
          page={pageOf(selectedPageId) ?? pages[0]}
          flags={selectedFlags}
          measured={rectanglesFrom(arrows)}
          drawn={drawnFor}
          onDraw={startTracing}
          onClose={() => setBundling(false)}
          onBundled={(formed) => refreshFlags(() => {
            setBundling(false)
            setArrows([])
            setTraced(null)
            openBundle(formed.measurement_id)
            setToast(`Bundle formed: ${formed.members.length} flags.`)
          })}
        />
      )}

      {clearing && (
        <ConfirmDialog
          title={STRIP_CLEAR_TITLE}
          message={STRIP_CLEAR_MESSAGE}
          confirmLabel="Clear strip"
          cancelLabel="Keep it"
          onConfirm={clearStrip}
          onCancel={() => setClearing(null)}
          busy={stripBusy}
          error={clearing.error}
        />
      )}

      {laying.popover && <LayPopover {...laying.popover} />}
      {templateForm && (
        <TemplateModal
          template={templateForm.template}
          patch={selected && selected.shape !== 'corner_quadrant' ? patchFrom(selected) : null}
          flagNumber={selected?.display_order}
          canShare={bundleWriter}
          projectId={pir.project_id}
          busy={templateForm.busy}
          error={templateForm.error}
          onSave={saveTemplate}
          onClose={() => setTemplateForm(null)}
        />
      )}
      {deletingTemplate && (
        <ConfirmDialog
          title={`Delete the template ${deletingTemplate.template.name}?`}
          message={`${deletingTemplate.template.scope === 'project' ? `Nobody on ${pir.project_id} can apply it after this. ` : ''}Flags it was applied to stay as they are.`}
          confirmLabel="Delete"
          cancelLabel="Keep it"
          onConfirm={deleteTemplate}
          onCancel={() => setDeletingTemplate(null)}
          busy={deletingTemplate.busy}
          error={deletingTemplate.error}
        />
      )}
      {placing?.kind === 'add' && (
        <AddFlagPopover at={placing.at} needsConfirming={!bundleWriter} busy={placing.busy} onPick={addFlag} onClose={() => setPlacing(null)} />
      )}
      {placing?.kind === 'cover' && (
        <CoverPopover at={placing.at} flag={placing.flag} busy={placing.busy} onSave={addCover} onClose={() => setPlacing(null)} />
      )}
      {arrowDraft && (
        <ArrowPopover
          at={arrowDraft.at}
          title={`Rectangle ${String.fromCharCode(65 + Math.floor(arrows.length / 2))} ${arrows.length % 2 ? 'width' : 'length'}`}
          drawn={drawnFeet(arrowDraft, arrowDraft.page.scale_px_per_ft)}
          onSave={(feet) => {
            setArrows(current => [...current, { pageId: arrowDraft.page.pir_page_id, from: arrowDraft.from, to: arrowDraft.to, feet }])
            setArrowDraft(null)
          }}
          onClose={() => setArrowDraft(null)}
        />
      )}
      {cornerDraft && (
        <ArrowPopover
          at={cornerDraft.at}
          title={`Side ${tracing.points.length}`}
          drawn={cornerDraft.drawn}
          start={cornerDraft.drawn.toFixed(2)}
          onSave={measureCorner}
          onClose={() => setCornerDraft(null)}
        />
      )}
      <SketchLegend userId={userId} pirId={pir.id} stackRef={stackRef} topRef={toolbarRef} office={office} />

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
