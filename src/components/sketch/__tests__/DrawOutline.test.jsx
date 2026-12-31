import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SketchWorkspace, { FEW_CORNERS } from '../SketchWorkspace'
import { DRAW_FIRST } from '../BundleModal'
import { outlineOf } from '../../../lib/polygonOutline'
import * as api from '../../../services/api'

// Phase 2b: a bundle's outline drawn on the page
vi.mock('../../../services/api', () => ({
  listFlags: vi.fn(), getContractItems: vi.fn(), createFlagOnPage: vi.fn(), updateFlag: vi.fn(), deleteFlag: vi.fn(), confirmFlag: vi.fn(),
  setPirPageScale: vi.fn(), listPirFeatures: vi.fn(), listPirSegments: vi.fn(), listFlagNonAssessableAreas: vi.fn(),
  updateSegment: vi.fn(), getPageTitleBlock: vi.fn(), putSidewalkStrip: vi.fn(), createSegment: vi.fn(), deleteSegment: vi.fn(),
  getMeasurement: vi.fn(), bundleFlags: vi.fn(), updateMeasurement: vi.fn(), unbundleMeasurement: vi.fn(), listPirMatchLines: vi.fn(),
  createFeature: vi.fn(), updateFeature: vi.fn(), deleteFeature: vi.fn(),
}))

const PIR = { id: 'pir-1', project_id: 'HWS0023' }
const PAGE = { pir_page_id: 'page-1', pir_id: PIR.id, page_number: 1, image_url: 'https://s/p1.png', width_px: 1200, height_px: 800,
  scale_px_per_ft: 10, rotation_deg: 0 }
const flag = (number, x, extra = {}) => ({
  id: `f${number}`, pir_id: PIR.id, pir_page_id: 'page-1', display_order: number, shape: 'rectangle', dimensions: { L: 5, W: 5 },
  sketch_x: x, sketch_y: 200, rotation: 0, surveyed_mark: 'number_only', surveyed_is_assessable: true, surveyed_non_assessable_reason: null,
  surveyed_thickness: '4in', classification: 'constructed_4', added_in_field: false, added_flag_confirmed: false, pay_item_id: null,
  computed_quantity: 25, reported_quantity: null, quantity: 25, quantity_delta_reason: null, ...extra,
})
// Flags 1 and 2 cover (275, 175) to (375, 225): 50 SF
const CORNERS = [{ x: 275, y: 175 }, { x: 375, y: 175 }, { x: 375, y: 225 }, { x: 275, y: 225 }]
const bundle = (extra = {}) => ({
  measurement_id: 'm1', outer_shape: 'polygon_with_arcs', outer_dimensions: outlineOf(CORNERS), outer_area: 50, deductions: [],
  needs_remeasure: false, surveyed_thickness: '4in', surveyed_is_assessable: true, frozen: false, created_at: '2026-12-30T10:00:00Z',
  members: [1, 2].map(n => ({ flag_id: `f${n}`, display_order: n, area_share_fraction: 0.5, quantity: 25, claimed_by_idr_id: null })),
  ...extra,
})

let flags
beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  window.scrollBy = vi.fn()
  flags = [flag(1, 300), flag(2, 350)]
  api.listFlags.mockImplementation(async () => structuredClone(flags))
  api.getContractItems.mockResolvedValue([])
  api.listPirFeatures.mockResolvedValue([])
  api.listPirSegments.mockResolvedValue([])
  api.listPirMatchLines.mockResolvedValue([])
  api.getMeasurement.mockResolvedValue(bundle())
  api.getPageTitleBlock.mockResolvedValue({ sidewalk_strip_points: null })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
    const zoom = this.dataset?.testid === 'rotated-page' ? parseFloat(this.style.width) / 100 : 0
    const [width, height] = [1200 * zoom, 800 * zoom]
    return { left: 0, top: 0, width, height, right: width, bottom: height }
  })
})
afterEach(() => { vi.restoreAllMocks() })

const at = (x, y, more = {}) => ({ clientX: x, clientY: y, button: 0, pointerId: 1, ...more })
const overlay = () => screen.getByTestId('sketch-overlay')
const press = (target, x, y, more) => fireEvent.pointerDown(target, at(x, y, more))
const click = (x, y, more, target = overlay()) => { press(target, x, y, more); fireEvent.pointerUp(target, at(x, y)) }
const dragHandle = (name, from, to) => {
  const handle = () => screen.getByRole('button', { name })
  press(handle(), ...from)
  fireEvent.pointerMove(handle(), at(...to))
  fireEvent.pointerUp(handle(), at(...to))
}
const key = (name) => fireEvent.keyDown(document.body, { key: name })
const drawButton = () => screen.getByRole('button', { name: 'Draw outline' })

async function renderLoaded(props = {}) {
  render(<SketchWorkspace pir={PIR} pages={[PAGE]} writer bundleWriter stripWriter userId="u1" {...props} />)
  await screen.findByRole('heading', { name: 'All flags' })
}
async function startDrawing(zoom = 1) {
  await renderLoaded()
  const [out, into] = [{ 0.25: 3, 0.5: 2 }[zoom] ?? 0, { 2: 3, 4: 5 }[zoom] ?? 0]
  for (let i = 0; i < out; i += 1) await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
  for (let i = 0; i < into; i += 1) await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
  expect(screen.getByTestId('zoom-level')).toHaveTextContent(`${zoom * 100}%`)
  click(300 * zoom, 200 * zoom, {}, screen.getByRole('button', { name: 'Flag #1' }))
  click(350 * zoom, 200 * zoom, { ctrlKey: true }, screen.getByRole('button', { name: 'Flag #2' }))
  await userEvent.click(drawButton())
}

describe('drawing an outline', () => {
  it.each([0.25, 0.5, 1, 2, 4])('at %f× zoom: corners snap to the flags, Enter opens the bundle window, Bundle saves it', async (zoom) => {
    await startDrawing(zoom)
    api.bundleFlags.mockResolvedValue(bundle())
    // Each click a screen pixel or two off its corner
    for (const { x, y } of CORNERS) click(x * zoom + 1, y * zoom - 1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument() // flags' corners at both ends: no length asked
    expect(screen.getByTestId('outline-bar')).toHaveTextContent('4 corners · 50.00 SF')
    key('Enter')
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Polygon + arcs' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByTestId('outline-total')).toHaveTextContent('50.00 SF')
    expect(within(dialog).queryByTestId('outline-outside')).not.toBeInTheDocument()
    expect(api.bundleFlags).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bundle' }))
    expect(api.bundleFlags).toHaveBeenCalledWith('page-1', ['f1', 'f2'], outlineOf(CORNERS))
  })

  it("asks a side's length unless both its ends are flags' corners, and moves the corner to it", async () => {
    await startDrawing()
    click(275, 175)
    click(500, 175)
    const box = screen.getByLabelText('Measured distance (ft)')
    expect(screen.getByRole('dialog', { name: 'Side 1' })).toHaveTextContent('About 22.50 ft')
    expect(box).toHaveValue(22.5)
    await userEvent.clear(box)
    await userEvent.type(box, '20{Enter}')
    click(475, 300)
    fireEvent.submit(screen.getByRole('dialog', { name: 'Side 2' })) // left as drawn
    click(275, 300)
    await userEvent.keyboard('{Escape}') // the corner dropped, not the drawing
    expect(screen.getByTestId('outline-bar')).toHaveTextContent('3 corners · 125.00 SF')
    key('Enter')
    expect(screen.getByRole('dialog')).toHaveTextContent('Polygon: 3 vertices, 0 arcs')
    expect(screen.getByRole('dialog')).toHaveTextContent('Flags #1, #2 reach outside the outline')
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Bundle' })).toBeEnabled() // a warning only
  })

  it('Enter needs three corners, Undo takes one back, a click on the first finishes, Esc drops it', async () => {
    await startDrawing()
    click(275, 175)
    click(375, 175)
    key('Enter')
    expect(screen.getByText(FEW_CORNERS)).toBeInTheDocument()
    click(375, 225)
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByTestId('outline-bar')).toHaveTextContent('2 corners')
    click(375, 225)
    click(275, 175, {}, screen.getByRole('button', { name: 'Drag corner 1' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('3 vertices')
    await userEvent.click(screen.getByRole('button', { name: 'Draw it again' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('outline-bar')).toBeInTheDocument()
    key('Escape')
    expect(screen.queryByTestId('outline-bar')).not.toBeInTheDocument()
    expect(drawButton()).toBeEnabled() // the flags are still selected
  })

  it('says why an outline that crosses itself cannot finish', async () => {
    await startDrawing()
    for (const [x, y] of [[275, 175], [375, 225], [375, 175]]) click(x, y)
    click(275, 300) // off a flag's corner: its length is asked
    fireEvent.submit(screen.getByRole('dialog'))
    key('Enter')
    expect(screen.getByRole('alert')).toHaveTextContent("an outline can't cross itself")
    expect(screen.getByTestId('outline-bar')).toBeInTheDocument()
  })

  it('Shift-click makes a side an arc, its top is dragged, and the window lists it', async () => {
    await startDrawing()
    for (const { x, y } of CORNERS) click(x, y)
    press(document.querySelector('[data-side="0"]'), 325, 175, { shiftKey: true })
    expect(screen.getByTestId('outline-bar')).toHaveTextContent('56.72 SF') // 0.6720 x 1 x 10 more
    dragHandle('Drag the arc of side 1', [325, 165], [325, 155])
    expect(screen.getByTestId('outline-bar')).toHaveTextContent('63.75 SF') // 0.6875 x 2 x 10 more
    key('Enter')
    const height = screen.getByLabelText('Side 1 arc height (ft)')
    expect(height).toHaveValue(2)
    await userEvent.clear(height)
    await userEvent.type(height, '1{Enter}')
    expect(screen.getByTestId('outline-total')).toHaveTextContent('56.72 SF')
    await userEvent.click(screen.getByRole('button', { name: 'Make side 1 a line' }))
    expect(screen.getByTestId('outline-total')).toHaveTextContent('50.00 SF')
  })

  it('starts from the bundle window too, dropping the arrows', async () => {
    await renderLoaded()
    click(300, 200, {}, screen.getByRole('button', { name: 'Flag #1' }))
    click(350, 200, { ctrlKey: true }, screen.getByRole('button', { name: 'Flag #2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Bundle flags (2)' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Polygon + arcs' }))
    expect(within(dialog).getByTestId('bundle-problem')).toHaveTextContent(DRAW_FIRST)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Draw outline' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('outline-bar')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Measure' })).toBeDisabled() // one tool at a time
  })
})

describe('a bundle drawn on the page', () => {
  const drawn = async (extra = {}, props = {}) => {
    flags = flags.map(found => ({ ...found, bundled: true, measurement_id: 'm1' }))
    api.getMeasurement.mockResolvedValue(bundle(extra))
    api.updateMeasurement.mockImplementation(async (id, body) => {
      const saved = bundle({ ...extra, needs_remeasure: false, ...body })
      api.getMeasurement.mockResolvedValue(saved)
      return saved
    })
    await renderLoaded(props)
  }
  const outline = () => screen.findByTestId('bundle-outline')
  const label = () => screen.getByRole('button', { name: 'Bundle M1' })

  it('shows its outline in place of the rings, solid, and dashed while it needs re-measuring', async () => {
    await drawn({ needs_remeasure: true })
    expect(await outline()).toHaveAttribute('stroke-dasharray')
    expect(await outline()).toHaveAttribute('stroke-width', '2')
    press(label(), 325, 200)
    await userEvent.click(await screen.findByRole('button', { name: 'Mark re-measured' }))
    await waitFor(async () => expect(await outline()).not.toHaveAttribute('stroke-dasharray'))
  })

  it('selected, a corner dragged is saved with its sides, and its panel reads it again', async () => {
    await drawn({ needs_remeasure: true })
    await outline()
    expect(screen.queryByRole('button', { name: 'Drag corner 2' })).not.toBeInTheDocument()
    press(label(), 325, 200)
    dragHandle('Drag corner 2', [375, 175], [425, 175])
    const moved = outlineOf([CORNERS[0], { x: 425, y: 175 }, CORNERS[2], CORNERS[3]])
    expect(api.updateMeasurement).toHaveBeenCalledWith('m1', { outer_shape: 'polygon_with_arcs', outer_dimensions: moved })
    await waitFor(() => expect(screen.getByTestId('outline-sides')).toHaveTextContent('15.00 ft'))
    expect(await outline()).not.toHaveAttribute('stroke-dasharray')
  })

  it('a corner dragged across another side is refused, and a refused save is put back', async () => {
    await drawn()
    await outline()
    press(label(), 325, 200)
    const before = (await outline()).getAttribute('points')
    dragHandle('Drag corner 2', [375, 175], [325, 300])
    expect(api.updateMeasurement).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent("can't cross itself")
    api.updateMeasurement.mockRejectedValue(new Error('frozen meanwhile'))
    dragHandle('Drag corner 2', [375, 175], [425, 175])
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('frozen meanwhile'))
    expect((await outline()).getAttribute('points')).toBe(before)
  })

  it('a quick drag, let go before its move is drawn, is a drag', async () => {
    await drawn()
    await outline()
    press(label(), 325, 200)
    const handle = screen.getByRole('button', { name: 'Drag corner 2' })
    act(() => {
      for (const [type, x] of [['pointerdown', 375], ['pointermove', 425], ['pointerup', 425]]) {
        handle.dispatchEvent(new PointerEvent(type, { bubbles: true, ...at(x, 175) }))
      }
    })
    expect(api.updateMeasurement).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('outline-sides')).toHaveTextContent('15.00 ft'))
  })

  it('a read begun before a change never undoes it, and one change is saved at a time', async () => {
    await drawn()
    await outline()
    press(label(), 325, 200)
    let answer
    const slow = new Promise(resolve => { answer = resolve })
    api.updateMeasurement.mockImplementation(() => slow)
    let late
    api.getMeasurement.mockImplementation(() => new Promise(resolve => { late = resolve }))
    flags = flags.map(found => ({ ...found, computed_quantity: 26 }))
    dragHandle('Drag corner 2', [375, 175], [425, 175])
    const moved = (await outline()).getAttribute('points')
    expect(screen.queryByRole('button', { name: 'Drag corner 2' })).not.toBeInTheDocument()
    late?.(bundle())
    expect((await outline()).getAttribute('points')).toBe(moved)
    api.getMeasurement.mockResolvedValue(bundle({ outer_dimensions: outlineOf([CORNERS[0], { x: 425, y: 175 }, CORNERS[2], CORNERS[3]]) }))
    answer(bundle({ outer_dimensions: outlineOf([CORNERS[0], { x: 425, y: 175 }, CORNERS[2], CORNERS[3]]) }))
    expect(await screen.findByRole('button', { name: 'Drag corner 2' })).toBeInTheDocument()
    expect((await outline()).getAttribute('points')).toBe(moved)
  })

  it("turns a side into an arc from the panel; the eye hides the sides' lengths", async () => {
    await drawn()
    await outline()
    press(label(), 325, 200)
    expect(screen.getByTestId('outline-measures')).toHaveTextContent("10.00'")
    await userEvent.click(screen.getByRole('button', { name: 'Hide the measurements of bundle M1' }))
    expect(screen.queryByTestId('outline-measures')).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Make side 1 an arc' }))
    expect(api.updateMeasurement).toHaveBeenCalledWith('m1', { outer_shape: 'polygon_with_arcs', outer_dimensions: outlineOf(CORNERS, { 0: 10 }) })
  })

  it('a frozen one has no handles', async () => {
    await drawn({ frozen: true, claimed_by_idr_number: '007' })
    await outline()
    press(label(), 325, 200)
    expect(await screen.findByRole('button', { name: 'Make side 1 an arc' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Drag corner/ })).not.toBeInTheDocument()
  })

  it('its label stays readable zoomed out: 11 px on the screen', async () => {
    await drawn()
    await outline()
    for (let i = 0; i < 3; i += 1) await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }))
    expect(Number(within(label()).getByText('M1').getAttribute('font-size')) * 0.25).toBeGreaterThanOrEqual(11)
  })

  it("anyone else sees the members' rings and no drawing tool", async () => {
    await drawn({}, { bundleWriter: false })
    expect(api.getMeasurement).not.toHaveBeenCalled()
    expect(document.querySelectorAll('[data-bundle-id="m1"] polygon')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Draw outline' })).not.toBeInTheDocument()
  })
})
