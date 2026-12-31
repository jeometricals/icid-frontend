import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SketchWorkspace, { BUNDLE_TREE } from '../SketchWorkspace'
import * as api from '../../../services/api'
import { MOCK_CONTRACT_ITEMS } from '../../../test/contractItems'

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
const STRIP = [{ x: 200, y: 100 }, { x: 1000, y: 100 }, { x: 1000, y: 210 }, { x: 200, y: 210 }]

let flags
let features

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  window.scrollBy = vi.fn()
  flags = [flag(1, 300), flag(2, 350), flag(3, 600)] // 1 and 2 share an edge
  features = []
  api.listFlags.mockImplementation(async () => structuredClone(flags))
  api.getContractItems.mockResolvedValue(MOCK_CONTRACT_ITEMS)
  api.listPirFeatures.mockImplementation(async () => structuredClone(features))
  api.listPirSegments.mockResolvedValue([])
  api.listPirMatchLines.mockResolvedValue([])
  api.getPageTitleBlock.mockResolvedValue({ sidewalk_strip_points: STRIP })
  api.createFlagOnPage.mockImplementation(async (id, body) => ({ ...flag(9, 0), ...body, id: 'new' }))
  api.updateFlag.mockImplementation(async (id, body) => ({ ...flags.find(found => found.id === id), ...body }))
  api.createFeature.mockImplementation(async (id, body) => ({ ...body, feature_id: 'ft-new', pir_page_id: id }))
  // The page on the screen, as wide as its zoom makes it (its box's inline width), at the window's origin
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
    const zoom = this.dataset?.testid === 'rotated-page' ? parseFloat(this.style.width) / 100 : 0
    const [width, height] = [1200 * zoom, 800 * zoom]
    return { left: 0, top: 0, width, height, right: width, bottom: height }
  })
})
afterEach(() => { vi.restoreAllMocks() })

async function renderLoaded(props = {}) {
  render(<SketchWorkspace pir={PIR} pages={[PAGE]} writer userId="u1" {...props} />)
  await screen.findByRole('heading', { name: 'All flags' })
}
const office = { stripWriter: true, bundleWriter: true }
const overlay = () => screen.getByTestId('sketch-overlay')
const shape = (number) => screen.getByRole('button', { name: `Flag #${number}` })
const at = (x, y, more = {}) => ({ clientX: x, clientY: y, button: 0, pointerId: 1, ...more })
const press = (target, x, y, more) => fireEvent.pointerDown(target, at(x, y, more))
const moveTo = (x, y, more) => fireEvent.pointerMove(overlay(), at(x, y, more))
const release = (x, y) => fireEvent.pointerUp(overlay(), at(x, y))
const click = (target, x, y, more) => { press(target, x, y, more); release(x, y) }
const zoomText = () => screen.getByTestId('zoom-level').textContent
const wheel = (deltaY, more = {}) => {
  const event = new WheelEvent('wheel', { deltaY, ctrlKey: true, bubbles: true, cancelable: true, clientX: 300, clientY: 200, ...more })
  // happy-dom's WheelEvent leaves out the mouse's own fields
  Object.defineProperties(event, { ctrlKey: { value: more.ctrlKey ?? true }, metaKey: { value: false }, clientX: { value: 300 }, clientY: { value: 200 } })
  fireEvent(overlay(), event)
  return event
}
// The buttons' stops from 100% to each zoom
const STEPS = { 25: ['Zoom out', 3], 50: ['Zoom out', 2], 100: ['Zoom in', 0], 200: ['Zoom in', 3], 400: ['Zoom in', 5] }
const zoomTo = async (percent) => {
  const [name, times] = STEPS[percent]
  for (let n = 0; n < times; n += 1) await userEvent.click(screen.getByRole('button', { name }))
  expect(zoomText()).toBe(`${percent}%`)
}

describe('zoom', () => {
  it('goes by stops, by Ctrl-wheel and by Ctrl + − 0, starting at 100%; a plain wheel scrolls', async () => {
    await renderLoaded()
    expect(zoomText()).toBe('100%')
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(zoomText()).toBe('125%')
    expect(screen.getByTestId('rotated-page').style.width).toBe('125%')
    fireEvent.keyDown(document.body, { key: '=', ctrlKey: true })
    expect(zoomText()).toBe('150%')
    fireEvent.keyDown(document.body, { key: '-', ctrlKey: true })
    expect(zoomText()).toBe('125%')
    await userEvent.click(screen.getByRole('button', { name: 'Reset the zoom' }))
    expect(wheel(-100).defaultPrevented).toBe(true)
    expect(zoomText()).toBe('122%')
    expect(wheel(-100, { ctrlKey: false }).defaultPrevented).toBe(false)
    expect(zoomText()).toBe('122%')
    for (let n = 0; n < 12; n += 1) wheel(-100)
    expect(zoomText()).toBe('400%')
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled()
  })

  it('leaves the zoom keys alone with a dialog open', async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Add flag' }))
    click(overlay(), 500, 500)
    fireEvent.keyDown(document.body, { key: '=', ctrlKey: true })
    expect(zoomText()).toBe('100%')
  })

  it('keeps what is under the pointer under it', async () => {
    await renderLoaded()
    const scroller = screen.getByTestId('rotated-page').parentElement
    wheel(-100) // (300, 200) of the window is a quarter across and down
    expect(scroller.scrollLeft).toBeCloseTo(0.25 * 1200 * 1.221 - 300, 0)
    expect(window.scrollBy.mock.calls.at(-1)[1]).toBeCloseTo(0.25 * 800 * 1.221 - 200, 0)
  })
})

describe.each([25, 50, 100, 200, 400])('every interaction at %i%%', (percent) => {
  const k = percent / 100

  it('selects a flag, and drags it only past 4 px of the screen', async () => {
    await renderLoaded()
    await zoomTo(percent)
    click(shape(3), 600 * k, 200 * k)
    expect(shape(3)).toHaveAttribute('aria-pressed', 'true')
    press(shape(3), 600 * k, 200 * k)
    moveTo(600 * k + 3, 200 * k)
    release(600 * k + 3, 200 * k)
    expect(api.updateFlag).not.toHaveBeenCalled()
    press(shape(3), 600 * k, 200 * k)
    moveTo(600 * k + 20, 200 * k)
    release(600 * k + 20, 200 * k)
    await waitFor(() => expect(api.updateFlag).toHaveBeenCalledWith('f3', { sketch_x: 600 + 20 / k, sketch_y: 200 }))
  })

  it('adds flags by Ctrl- and Shift-click', async () => {
    await renderLoaded(office)
    await zoomTo(percent)
    click(shape(1), 300 * k, 200 * k)
    click(shape(3), 600 * k, 200 * k, { shiftKey: true })
    expect(screen.getByTestId('selection-count')).toHaveTextContent('3 flags selected')
    click(shape(2), 350 * k, 200 * k, { ctrlKey: true })
    expect(screen.getByTestId('selection-count')).toHaveTextContent('2 flags selected')
  })

  it("draws a DWU's and a corner quadrant's handles at least 7 px on the screen, and turns the DWU", async () => {
    features = [{ feature_id: 'dwu', pir_page_id: 'page-1', feature_type: 'detectable_warning', area_impact: 'marker_only', shape: 'rectangle',
      dimensions: { L: 2, W: 4 }, sketch_x: 800, sketch_y: 400, rotation: 0, pay_item_id: null, computed_quantity: 8 }]
    flags = [flag(1, 300, { shape: 'corner_quadrant', dimensions: { H: 2, C: 8.49, R1: 6, R2: 6, A: 0, B: 0 }, surveyed_is_assessable: false })]
    api.updateFeature.mockImplementation(async (id, body) => ({ ...features[0], ...body }))
    await renderLoaded()
    await zoomTo(percent)
    const dwu = screen.getByRole('button', { name: /Detectable warning unit/ })
    press(dwu, 800 * k, 400 * k)
    release(800 * k, 400 * k)
    const handle = screen.getByTestId('dwu-rotate-handle')
    const knob = handle.querySelector('circle')
    expect(Number(knob.getAttribute('r')) * k).toBeGreaterThanOrEqual(6.99)
    press(handle, 800 * k, Number(knob.getAttribute('cy')) * k)
    moveTo(800 * k + 100, 400 * k)
    release(800 * k + 100, 400 * k)
    await waitFor(() => expect(api.updateFeature).toHaveBeenCalledWith('dwu', { rotation: 90 }))
    click(shape(1), 300 * k, 200 * k)
    const handles = overlay().querySelectorAll('[data-handle]')
    expect(handles.length).toBeGreaterThan(0)
    handles.forEach(found => expect(Number(found.getAttribute('r')) * k).toBeGreaterThanOrEqual(6.99))
  })

  it('snaps an arrow within 10 px of the screen and half a foot, unless Shift is held', async () => {
    await renderLoaded(office)
    await zoomTo(percent)
    await userEvent.click(screen.getByRole('button', { name: 'Measure' }))
    const reach = Math.min(10, 5 * k) * 0.7 // flag 1's top left corner is (275, 175)
    press(overlay(), 275 * k - reach, 175 * k)
    moveTo(375 * k + reach, 175 * k)
    release(375 * k + reach, 175 * k)
    expect(await screen.findByText("About 10.00 ft by the page's scale.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    press(overlay(), 275 * k, 175 * k)
    moveTo(375 * k + reach, 175 * k, { shiftKey: true })
    release(375 * k + reach, 175 * k)
    expect(await screen.findByText(`About ${(10 + reach / k / 10).toFixed(2)} ft by the page's scale.`)).toBeInTheDocument()
  })

  it('places a flag where the page is clicked', async () => {
    await renderLoaded(office)
    await zoomTo(percent)
    await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    click(overlay(), 640 * k, 400 * k)
    await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalledWith('page-1', expect.objectContaining({ sketch_x: 640, sketch_y: 400 })))
  })
})

describe('field and office mode', () => {
  it("starts in the default mode, and keeps the user's pick", async () => {
    await renderLoaded({ defaultMode: 'field' })
    expect(screen.getByRole('button', { name: 'Field' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(screen.getByRole('toolbar', { name: 'Shapes' })).getAllByRole('button')[0]).toHaveTextContent('Add flag')
    expect(screen.queryByTestId('sidewalk-strip')).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Assessable?' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Office' }))
    expect(screen.getByTestId('sidewalk-strip')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Assessable?' })).toBeInTheDocument()
    expect(window.localStorage.getItem('u1:sketch_mode')).toBe('office')
  })

  it("previews how much of a flag is inside the page's strip", async () => {
    await renderLoaded(office)
    click(shape(1), 300, 200) // y 175 to 225, the strip ending at 210
    expect(screen.getByTestId('strip-share')).toHaveTextContent('70% of it lies inside')
  })
})

describe('adding a flag in the field', () => {
  it('asks what it is where the page is clicked, over a flag too, and adds it 5 x 5', async () => {
    await renderLoaded({ defaultMode: 'field' })
    await userEvent.click(screen.getByRole('button', { name: 'Add flag' }))
    click(shape(1), 300, 200)
    const dialog = screen.getByRole('dialog', { name: 'Add a flag here' })
    expect(dialog).toHaveTextContent("doesn't bill until an OE or an RE confirms it")
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Constructed 7"' }))
    await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalledWith('page-1', {
      display_order: 4, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: 300, sketch_y: 200, rotation: 0,
      added_in_field: true, classification: 'constructed_7',
    }))
    expect(await screen.findByText('Flag #4 added: it waits for an OE or an RE to confirm it.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('queues the ones waiting for an OE, who confirms them', async () => {
    flags.push(flag(4, 800, { added_in_field: true, surveyed_mark: 'none' }))
    api.confirmFlag.mockImplementation(async (id) => ({ ...flags.find(found => found.id === id), added_flag_confirmed: true }))
    await renderLoaded(office)
    const queue = screen.getByRole('region', { name: 'Added flags to confirm' })
    expect(queue).toHaveTextContent('1 added flag to confirm')
    await userEvent.click(within(queue).getByRole('button', { name: 'Confirm flag #4' }))
    expect(api.confirmFlag).toHaveBeenCalledWith('f4')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Added flags to confirm' })).not.toBeInTheDocument())
  })
})

describe('covers', () => {
  it('takes one with a size off the flag under it, and reads the flags again', async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Cover' }))
    click(shape(2), 350, 200)
    await userEvent.type(screen.getByLabelText('Diameter (ft)'), '2')
    expect(screen.getByTestId('cover-effect')).toHaveTextContent('3.14 SF comes off flag #2.')
    await userEvent.click(screen.getByRole('button', { name: 'Place cover' }))
    await waitFor(() => expect(api.createFeature).toHaveBeenCalledWith('page-1', expect.objectContaining({
      feature_type: 'utility_cover', area_impact: 'subtract', flag_id: 'f2', shape: 'circle', dimensions: { r: 1 } })))
    await waitFor(() => expect(api.listFlags).toHaveBeenCalledTimes(2))
    expect(await screen.findByTestId('cover-panel')).toBeInTheDocument()
  })

  it('is a marker off every flag, and refused on a claimed one', async () => {
    flags[2].claimed_by_idr_id = 'idr-1'
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Cover' }))
    click(overlay(), 900, 600)
    expect(screen.getByTestId('cover-effect')).toHaveTextContent('Not on a flag')
    await userEvent.click(screen.getByRole('button', { name: 'Place cover' }))
    await waitFor(() => expect(api.createFeature).toHaveBeenCalledWith('page-1', expect.objectContaining({ area_impact: 'marker_only', flag_id: null, shape: null })))
    click(overlay(), 600, 200)
    expect(screen.getByRole('alert')).toHaveTextContent('Flag #3 is claimed by an approved IDR')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens a cover clicked on the page, and deletes it', async () => {
    features = [{ feature_id: 'c1', pir_page_id: 'page-1', feature_type: 'utility_cover', area_impact: 'subtract', flag_id: 'f1', shape: 'circle',
      dimensions: { r: 1 }, sketch_x: 300, sketch_y: 200, rotation: 0 }]
    await renderLoaded()
    press(screen.getByRole('button', { name: 'Utility cover' }), 300, 200)
    expect(screen.getByRole('heading', { name: 'Utility cover on flag #1' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete cover' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete cover' }))
    expect(api.deleteFeature).toHaveBeenCalledWith('c1')
  })
})

describe('measuring', () => {
  const draw = async (from, to, feet) => {
    press(overlay(), ...from)
    moveTo(...to)
    release(...to)
    await userEvent.type(await screen.findByLabelText('Measured distance (ft)'), `${feet}{Enter}`)
  }

  it("fills in the bundle's outline from a length and a width", async () => {
    await renderLoaded(office)
    click(shape(1), 300, 200)
    click(shape(2), 350, 200, { ctrlKey: true })
    await userEvent.click(screen.getByRole('button', { name: 'Measure' }))
    await draw([275, 175], [375, 175], '10.25')
    expect(screen.getByTestId('measure-bar')).toHaveTextContent('Now drag the width')
    await draw([375, 175], [375, 225], '5')
    expect(screen.getByTestId('measure-bar')).toHaveTextContent('10.25 × 5 ft = 51.25 SF')
    expect(screen.getByTestId('measure-arrows')).toHaveTextContent("A length 10.25'A width 5'")
    await userEvent.click(screen.getByRole('button', { name: 'Bundle 2 flags with these' }))
    expect(screen.getByLabelText('Rectangle A length (ft)')).toHaveValue(10.25)
    expect(screen.getByLabelText('Rectangle A width (ft)')).toHaveValue(5)
  })

  it('refuses a width along the length, and a click is no arrow', async () => {
    await renderLoaded(office)
    await userEvent.click(screen.getByRole('button', { name: 'Measure' }))
    click(overlay(), 500, 500)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await draw([275, 175], [375, 175], '10')
    press(overlay(), 275, 225)
    moveTo(375, 225)
    release(375, 225)
    expect(screen.getByRole('alert')).toHaveTextContent('runs across the first')
  })

  it("isn't offered to an inspector", async () => {
    await renderLoaded()
    expect(screen.queryByRole('button', { name: 'Measure' })).not.toBeInTheDocument()
  })
})

describe('trees', () => {
  it("can't be bundled", async () => {
    flags[1] = flag(2, 350, { classification: 'tree', is_tree: true, surveyed_is_assessable: false })
    await renderLoaded(office)
    click(shape(1), 300, 200)
    click(shape(2), 350, 200, { ctrlKey: true })
    expect(screen.getByRole('button', { name: /Bundle flags/ })).toBeDisabled()
    expect(screen.getByTestId('multi-selection')).toHaveTextContent(BUNDLE_TREE)
  })
})

describe('the legend', () => {
  const legend = () => screen.getByRole('note', { name: 'Sketch legend' })

  it('is one for every page, off them, listing assessability in office mode only', async () => {
    await renderLoaded({ pages: [PAGE, { ...PAGE, pir_page_id: 'page-2', page_number: 2 }] })
    expect(screen.getAllByTestId('rotated-page')).toHaveLength(2)
    expect(screen.getByTestId('page-stack')).not.toContainElement(legend())
    expect(legend()).toHaveTextContent('Constructed 4"Constructed 7"ExistingTreeNot assessable')
    await userEvent.click(screen.getByRole('button', { name: 'Field' }))
    expect(legend()).not.toHaveTextContent('Not assessable')
  })

  it('is dragged by its title, remembered, and put back', async () => {
    await renderLoaded()
    const grip = screen.getByTestId('legend-grip')
    fireEvent.pointerDown(grip, at(10, 10))
    fireEvent.pointerMove(grip, at(310, 210))
    fireEvent.pointerUp(grip, at(310, 210))
    const [left, top] = [parseFloat(legend().style.left), parseFloat(legend().style.top)]
    expect([left, top]).toEqual([300, 200])
    expect(JSON.parse(window.localStorage.getItem('u1:pir-1:legend_position'))).toEqual({ x: 300, y: 200 })
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(parseFloat(legend().style.left)).toBe(300)
    await userEvent.click(screen.getByRole('button', { name: "Reset the legend's position" }))
    expect(window.localStorage.getItem('u1:pir-1:legend_position')).toBeNull()
  })

  it('forgets a place no longer in the window', async () => {
    window.localStorage.setItem('u1:pir-1:legend_position', '{"x":9000,"y":10}')
    await renderLoaded()
    expect(parseFloat(legend().style.left)).toBeLessThan(window.innerWidth)
  })
})
