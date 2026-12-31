import { useState } from 'react'
import { createFlagsOnPage } from '../../services/api'
import { flagOutline } from '../../lib/flagGeometry'
import { formatArea } from '../../lib/flagArea'
import { nextDisplayOrder } from '../../lib/flags'
import {
  MAX_LAID, OFF_PAGE, TOO_SHORT, areaPieces, fillCount, flagsUnder, laidFlags, longerAxis, onPage, rowPieces, runLength,
  runsAcross, totalArea,
} from '../../lib/layFlags'
import { BUILTIN_FLAG_TEMPLATES } from '../../data/flagTemplates'

export const HOW_MANY = `Type how many flags: 1 to ${MAX_LAID}.`
export const ROW_SIZES = 'A length and a width are above 0 ft; a gap is 0 ft or more.'
export const AREA_CORNERS = 'An area takes three corners or more.'
export const AREA_ONE_PAGE = 'An area is drawn on one page: finish or cancel this one first.'

const numberIn = (typed) => (typed.trim() === '' ? NaN : Number(typed))
const sizeOf = ({ patch }) => (patch.shape === 'rectangle' ? { length: String(patch.dimensions.L), width: String(patch.dimensions.W) } : {})

/**
 * The Row and Area tools of the sketch workspace (Slice Bulk Measurement B). A row is dragged on a page, an area drawn
 * corner by corner; then LayPopover asks how to fill it, the flags shown on the page as it does, and Add adds them all in
 * one go (createFlagsOnPage), or none. The template and a row's sizes stay for the next one until the workspace closes.
 * Takes pages, flags, templates (the built-in ones and the saved), scaleReason(page) (why a page without a scale takes
 * none), onAdded(flags) and onProblem(message, or null).
 * Returns {tool ('row' | 'area' | null), drawing (nothing drawn yet to fill), corners (of the area so far), start(tool),
 * stop(), undo(), finish(), canvas(page) (SketchCanvas's props), popover (LayPopover's props, or null)}.
 */
export default function useLaying({ pages, flags, templates, scaleReason, onAdded, onProblem }) {
  const [tool, setTool] = useState(null)
  const [area, setArea] = useState(null) // {pageId, points, at}: the area being drawn
  const [draft, setDraft] = useState(null) // {pageId, at, from, to} or {pageId, at, points}: drawn, being filled in
  const [turned, setTurned] = useState(false) // the run goes the other way than the drawing's longer side
  const [form, setForm] = useState({ templateId: BUILTIN_FLAG_TEMPLATES[0].id, length: '5', width: '5', gap: '0', count: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const pageOf = (id) => pages.find(page => page.pir_page_id === id) ?? null
  const flagsOn = (page) => flags.filter(flag => flag.pir_page_id === page.pir_page_id)
  const template = templates.find(({ id }) => id === form.templateId) ?? BUILTIN_FLAG_TEMPLATES[0]

  const stop = () => {
    setTool(null)
    setArea(null)
    setDraft(null)
    setError(null)
  }
  const fill = (drawn) => {
    setTurned(false)
    setError(null)
    setForm(current => ({ ...current, count: '' }))
    setDraft(drawn)
  }

  // What a run or an area comes to as the form stands: {axis, fill, pieces, area, problem, over}
  const plan = (drawn) => {
    const page = pageOf(drawn.pageId)
    const scale = page.scale_px_per_ft
    const box = drawn.points
      ? { from: { x: Math.min(...drawn.points.map(p => p.x)), y: Math.min(...drawn.points.map(p => p.y)) },
        to: { x: Math.max(...drawn.points.map(p => p.x)), y: Math.max(...drawn.points.map(p => p.y)) } } : drawn
    const natural = longerAxis(box)
    const axis = turned ? (natural === 'x' ? 'y' : 'x') : natural
    const [length, width, gap] = [form.length, form.width, form.gap].map(numberIn)
    const sized = length > 0 && width > 0 && gap >= 0 && [length, width, gap].every(Number.isFinite)
    const holds = !drawn.points && sized ? fillCount(runLength(box, axis, scale), length, gap) : 0
    const count = !drawn.points && form.count.trim() === '' ? holds : numberIn(form.count)
    const found = { axis, fill: holds, pieces: [], area: 0, over: [] }
    if (!drawn.points && !sized) return { ...found, problem: ROW_SIZES }
    if (!drawn.points && form.count.trim() === '' && holds === 0) return { ...found, problem: TOO_SHORT }
    if (!Number.isInteger(count) || count < 1 || count > MAX_LAID) return { ...found, problem: HOW_MANY }
    const { pieces, problem } = drawn.points ? areaPieces(drawn.points, { axis, count }, scale, page.rotation_deg)
      : { pieces: rowPieces(drawn, { axis, length, width, gap, count }, scale), problem: null }
    if (problem) return { ...found, problem }
    const { quadrant, flags: under } = flagsUnder(pieces, flagsOn(page), scale)
    const laid = { ...found, pieces, area: totalArea(pieces), over: under.map(flag => flag.display_order) }
    if (quadrant) {
      return { ...laid, problem: drawn.points ? `Area overlaps corner quadrant #${quadrant.display_order}: draw around it.`
        : `Row overlaps corner quadrant #${quadrant.display_order}: end the row before it.` }
    }
    return { ...laid, problem: onPage(pieces, page) ? null : OFF_PAGE }
  }
  const filled = draft && pageOf(draft.pageId) ? plan(draft) : null

  const add = async () => {
    const page = pageOf(draft.pageId)
    setBusy(true)
    setError(null)
    try {
      const created = await createFlagsOnPage(page.pir_page_id, laidFlags(filled.pieces, template, flags))
      stop()
      onAdded(created)
    } catch (err) {
      setError(`${err.message.replace(/\.$/, '')}. No flag was added.`)
    }
    setBusy(false)
  }

  const refused = (page) => {
    if (page.scale_px_per_ft != null) return false
    onProblem(scaleReason(page))
    return true
  }
  const drawing = tool !== null && draft === null

  return {
    tool,
    drawing,
    corners: area?.points.length ?? 0,
    start: (next) => { stop(); setTool(next) },
    stop,
    undo: () => setArea(current => (current?.points.length > 1 ? { ...current, points: current.points.slice(0, -1) } : null)),
    finish: () => {
      if (!area || area.points.length < 3) onProblem(AREA_CORNERS)
      else {
        const { problem } = areaPieces(area.points, { axis: 'x', count: 1 }, pageOf(area.pageId).scale_px_per_ft)
        onProblem(problem)
        if (!problem) fill(area)
      }
    },
    canvas: (page) => {
      const scale = page.scale_px_per_ft
      const here = (item) => item?.pageId === page.pir_page_id
      return {
        layingRow: drawing && tool === 'row',
        rowPreview: (drag) => {
          if (!scale) return null
          const { pieces, area: total, axis, problem } = plan({ ...drag, pageId: page.pir_page_id })
          return {
            outlines: pieces.map(piece => flagOutline(piece, scale)),
            text: `${pieces.length} flag${pieces.length === 1 ? '' : 's'} · ${formatArea(total)} · ${runsAcross(axis, page.rotation_deg) ? 'across' : 'down'}`
              + (problem?.startsWith('Row overlaps') ? ' · over a corner quadrant' : ''),
          }
        },
        onRow: (drag, at) => {
          if (refused(page)) return
          onProblem(null)
          fill({ ...drag, pageId: page.pir_page_id, at })
        },
        layingArea: drawing && tool === 'area' && (!area || here(area)),
        areaPoints: drawing && here(area) ? area.points : [],
        onAreaPoint: (point, same, at) => {
          if (refused(page)) return
          onProblem(null)
          setArea(current => {
            if (!current) return { pageId: page.pir_page_id, points: [point], at }
            const last = current.points.at(-1)
            return Math.hypot(point.x - last.x, point.y - last.y) < same ? current : { ...current, points: [...current.points, point], at }
          })
        },
        laid: here(draft) && filled ? filled.pieces.map(piece => flagOutline(piece, scale)) : [],
        laidFrom: nextDisplayOrder(flags),
      }
    },
    popover: filled && {
      tool,
      at: draft.at,
      form,
      fill: filled.fill,
      templates,
      across: runsAcross(filled.axis, pageOf(draft.pageId).rotation_deg),
      pieces: filled.pieces,
      area: filled.area,
      problem: filled.problem,
      over: filled.over,
      busy,
      error,
      onChange: (changes) => {
        setError(null)
        const picked = changes.templateId && templates.find(({ id }) => id === changes.templateId)
        setForm(current => ({ ...current, ...changes, ...(picked ? sizeOf(picked) : {}) }))
      },
      onTurn: () => setTurned(current => !current),
      onAdd: add,
      // Back to drawing: an area keeps its corners, to adjust
      onClose: () => {
        if (busy) return
        setDraft(null)
        setError(null)
      },
    },
  }
}
