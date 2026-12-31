import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SketchWorkspace, {
  BUNDLE_CORNER_QUADRANT, BUNDLE_CROSS_PAGE, BUNDLE_EXISTING, BUNDLE_LINE_READER, NO_SCALE_REASON, PANEL_EMPTY_WRITER_TEXT,
} from '../SketchWorkspace'
import { EMPTY_TEXT } from '../FlagsFallbackList'
import * as api from '../../../services/api'
import { MOCK_CONTRACT_ITEMS } from '../../../test/contractItems'
import { framePlacement } from '../../../lib/cornerQuadrantBoundary'

vi.mock('../../../services/api', () => ({
  listFlags: vi.fn(), getContractItems: vi.fn(), createFlagOnPage: vi.fn(), updateFlag: vi.fn(), deleteFlag: vi.fn(),
  setPirPageScale: vi.fn(), listPirFeatures: vi.fn(), listPirSegments: vi.fn(), listFlagNonAssessableAreas: vi.fn(),
  updateSegment: vi.fn(), getPageTitleBlock: vi.fn(), putSidewalkStrip: vi.fn(), createSegment: vi.fn(), deleteSegment: vi.fn(),
  getMeasurement: vi.fn(), bundleFlags: vi.fn(), updateMeasurement: vi.fn(), unbundleMeasurement: vi.fn(), listPirMatchLines: vi.fn(),
  createFeature: vi.fn(), updateFeature: vi.fn(), deleteFeature: vi.fn(), updateFlags: vi.fn(), createFlagsOnPage: vi.fn(),
  listFlagTemplates: vi.fn(), createFlagTemplate: vi.fn(), updateFlagTemplate: vi.fn(), deleteFlagTemplate: vi.fn(),
}))

const PIR = { id: 'pir-1', project_id: 'HWS0023' }
const page = (number, extra = {}) => ({
  pir_page_id: `page-${number}`, pir_id: PIR.id, page_number: number, image_url: `https://s/p${number}.png`,
  width_px: 1200, height_px: 800, scale_px_per_ft: 10, rotation_deg: 0, ...extra,
})
const PAGES = [page(1), page(2)]
const flag = (id, extra = {}) => ({
  id, pir_id: PIR.id, pir_page_id: 'page-1', display_order: 1, shape: 'rectangle', dimensions: { L: 5, W: 5 },
  sketch_x: 300, sketch_y: 200, rotation: 0, surveyed_mark: 'number_only', surveyed_is_assessable: true,
  surveyed_non_assessable_reason: null, surveyed_thickness: '4in', added_in_field: false, pay_item_id: null,
  computed_quantity: 25, reported_quantity: null, quantity: 25, quantity_delta_reason: null, ...extra,
})

let flags

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  flags = [flag('f1'), flag('f2', { display_order: 2, sketch_x: 800, sketch_y: 500, surveyed_thickness: '7in' }),
    flag('f3', { display_order: 3, pir_page_id: 'page-2', pay_item_id: 'ci-1', reported_quantity: 30 })]
  api.listFlags.mockImplementation(async () => structuredClone(flags))
  api.getContractItems.mockResolvedValue(MOCK_CONTRACT_ITEMS)
  api.listPirFeatures.mockResolvedValue([])
  api.listPirSegments.mockResolvedValue([])
  api.listPirMatchLines.mockResolvedValue([])
  api.listFlagNonAssessableAreas.mockResolvedValue([])
  api.getPageTitleBlock.mockResolvedValue(null) // no title block, so no sidewalk strip
  api.createFlagOnPage.mockImplementation(async (pageId, body) => ({ ...flag('new'), ...body, pir_page_id: pageId }))
  api.updateFlag.mockImplementation(async (id, body) => ({ ...flags.find(found => found.id === id), ...body }))
  api.updateFlags.mockImplementation(async (pirId, ids, patch) => ids.map(id => ({ ...flags.find(found => found.id === id), ...patch })))
  api.createFlagsOnPage.mockImplementation(async (pageId, bodies) => bodies.map((body, index) => ({ ...flag(`laid-${index}`), ...body, pir_page_id: pageId })))
  api.listFlagTemplates.mockResolvedValue([])
  api.deleteFlag.mockResolvedValue(undefined)
  api.setPirPageScale.mockImplementation(async (id, scale) => ({ ...PAGES.find(found => found.pir_page_id === id), scale_px_per_ft: scale }))
  // The page's box on screen: the rotated page at its own size, at the screen's origin (one screen pixel per page pixel)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
    if (this.dataset?.testid !== 'rotated-page') return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }
    const width = Number(this.dataset.width)
    const height = Number(this.dataset.height)
    return { left: 0, top: 0, width, height, right: width, bottom: height }
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

function renderWorkspace(props = {}) {
  const handlers = { onPageSaved: vi.fn(), onPageVisible: vi.fn(), onImageError: vi.fn(), onRotate: vi.fn(), onSetScale: vi.fn() }
  // One page unless the test asks for more (Slice Y4b draws every page it is given); `page` picks which
  const { page, ...rest } = props
  const pages = rest.pages ?? [page ?? PAGES[0]]
  const view = render(<SketchWorkspace pir={PIR} pages={pages} writer {...handlers} {...rest} />)
  return { ...handlers, ...view }
}

async function renderLoaded(props) {
  const result = renderWorkspace(props)
  await screen.findByRole('heading', { name: 'All flags' })
  return result
}

const overlay = () => screen.getByTestId('sketch-overlay')
const flagShape = (number) => screen.getByRole('button', { name: `Flag #${number}` })
const press = (target, x, y) => fireEvent.pointerDown(target, { clientX: x, clientY: y, button: 0, pointerId: 1 })
const moveTo = (x, y) => fireEvent.pointerMove(overlay(), { clientX: x, clientY: y, pointerId: 1 })
const release = (x, y) => fireEvent.pointerUp(overlay(), { clientX: x, clientY: y, pointerId: 1 })
const click = (target, x, y) => { press(target, x, y); release(x, y) }

describe('SketchWorkspace — the sketch', () => {
  it("reads the PIR's flags and contract items, and draws this page's flags in the colours of what they are", async () => {
    await renderLoaded()
    expect(api.listFlags).toHaveBeenCalledWith(PIR.id)
    expect(api.getContractItems).toHaveBeenCalledWith('HWS0023')
    expect(flagShape(1).querySelector('polygon')).toHaveAttribute('stroke', '#2563eb')
    expect(flagShape(2).querySelector('polygon')).toHaveAttribute('stroke', '#a16207')
    expect(screen.queryByRole('button', { name: 'Flag #3' })).not.toBeInTheDocument()
    // A 5 ft square at 10 px/ft, centred on (300, 200)
    expect(flagShape(1).querySelector('polygon')).toHaveAttribute('points', '275.00,175.00 325.00,175.00 325.00,225.00 275.00,225.00')
  })

  it('shows a failed read with Retry', async () => {
    api.listFlags.mockRejectedValueOnce(new Error('Not a member of this project'))
    renderWorkspace()
    expect(await screen.findByText("Couldn't load the flags: Not a member of this project")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('heading', { name: 'All flags' })).toBeInTheDocument()
  })
})

describe('SketchWorkspace — placing flags', () => {
  it('arms a shape (a crosshair over the page) and Esc disarms it', async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Shapes' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Trapezoid' }))
    expect(screen.getByRole('button', { name: 'Trapezoid' })).toHaveAttribute('aria-pressed', 'true')
    expect(overlay()).toHaveClass('cursor-crosshair')
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Trapezoid' })).toHaveAttribute('aria-pressed', 'false')
    expect(overlay()).not.toHaveClass('cursor-crosshair')
  })

  it('places the armed shape where the page is clicked, with the defaults, and selects it', async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    click(overlay(), 640, 410)
    await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalled())
    expect(api.createFlagOnPage).toHaveBeenCalledWith('page-1', {
      display_order: 4, shape: 'rectangle', dimensions: { L: 5, W: 5 }, sketch_x: 640, sketch_y: 410, rotation: 0,
      surveyed_mark: 'number_only', surveyed_is_assessable: true, classification: 'constructed_4', added_in_field: false,
    })
    expect(await screen.findByRole('button', { name: 'Flag #4' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('complementary', { name: 'Flag #4' })).toBeInTheDocument()
    // The shape stays armed for the next one
    expect(screen.getByRole('button', { name: 'Rectangle' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('stores the place in native page pixels on a turned page', async () => {
    const turned = { ...PAGES[0], rotation_deg: 90 }
    await renderLoaded({ page: turned })
    await userEvent.click(screen.getByRole('button', { name: 'Shapes' }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Arc' }))
    // Turned a quarter clockwise, the page's top-left corner (0, 0) shows at the box's top right (800, 0)
    click(overlay(), 800, 0)
    await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalled())
    const [, body] = api.createFlagOnPage.mock.calls[0]
    expect(body.sketch_x).toBeCloseTo(0)
    expect(body.sketch_y).toBeCloseTo(0)
  })

  it('says why nothing can be drawn on a page without a scale', async () => {
    await renderLoaded({ page: { ...PAGES[0], scale_px_per_ft: null } })
    expect(screen.getByRole('button', { name: 'Rectangle' })).toBeDisabled()
    expect(screen.getByText(NO_SCALE_REASON)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Calibrate' })).toBeEnabled()
  })

  it('shows a refused placement', async () => {
    api.createFlagOnPage.mockRejectedValue(Object.assign(new Error('Page is deleted'), { status: 400 }))
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    click(overlay(), 100, 100)
    expect(await screen.findByText("Couldn't add the flag: Page is deleted")).toBeInTheDocument()
  })
})

describe('SketchWorkspace — selecting and deleting', () => {
  it('selects a flag by clicking it and clears the selection on empty page', async () => {
    await renderLoaded()
    expect(screen.getByText(PANEL_EMPTY_WRITER_TEXT)).toBeInTheDocument()
    click(flagShape(2), 800, 500)
    expect(flagShape(2)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('complementary', { name: 'Flag #2' })).toBeInTheDocument()
    click(overlay(), 50, 50)
    expect(flagShape(2)).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText(PANEL_EMPTY_WRITER_TEXT)).toBeInTheDocument()
  })

  it('deletes the selected flag with the Delete key', async () => {
    await renderLoaded()
    click(flagShape(1), 300, 200)
    await userEvent.keyboard('{Delete}')
    await waitFor(() => expect(api.deleteFlag).toHaveBeenCalledWith('f1'))
    expect(screen.queryByRole('button', { name: 'Flag #1' })).not.toBeInTheDocument()
    expect(screen.getByText('Flag #1 deleted.')).toBeInTheDocument()
  })

  it("deletes with the panel's button, and keeps the flag when refused", async () => {
    api.deleteFlag.mockRejectedValueOnce(new Error('Demo mode: flags are read-only'))
    await renderLoaded()
    click(flagShape(1), 300, 200)
    await userEvent.click(screen.getByRole('button', { name: 'Delete flag' }))
    expect(await screen.findByText("Couldn't delete flag #1: Demo mode: flags are read-only")).toBeInTheDocument()
    expect(flagShape(1)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Delete flag' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Flag #1' })).not.toBeInTheDocument())
  })

  it("updates the drawing from the panel's saved answer", async () => {
    await renderLoaded()
    click(flagShape(1), 300, 200)
    await userEvent.click(screen.getByRole('radio', { name: 'Tree' }))
    // The flag's own outline (behind it, the selection's blue rim)
    await waitFor(() => expect(flagShape(1).querySelector('polygon:not([data-testid])')).toHaveAttribute('stroke', '#15803d'))
  })
})

describe('SketchWorkspace — dragging', () => {
  it('moves a selected flag with the pointer and saves its new place on release', async () => {
    await renderLoaded()
    click(flagShape(1), 300, 200) // select it first
    press(flagShape(1), 300, 200)
    moveTo(330, 240)
    // The overlay follows the pointer before anything is saved
    expect(flagShape(1).querySelector('polygon')).toHaveAttribute('points', '305.00,215.00 355.00,215.00 355.00,265.00 305.00,265.00')
    expect(api.updateFlag).not.toHaveBeenCalled()
    release(330, 240)
    await waitFor(() => expect(api.updateFlag).toHaveBeenCalledWith('f1', { sketch_x: 330, sketch_y: 240 }))
  })

  it('puts the flag back on Esc', async () => {
    await renderLoaded()
    click(flagShape(1), 300, 200)
    press(flagShape(1), 300, 200)
    moveTo(400, 400)
    await userEvent.keyboard('{Escape}')
    release(400, 400)
    expect(api.updateFlag).not.toHaveBeenCalled()
    expect(flagShape(1).querySelector('polygon')).toHaveAttribute('points', '275.00,175.00 325.00,175.00 325.00,225.00 275.00,225.00')
  })

  it("doesn't drag a flag that wasn't selected yet, and puts a refused move back", async () => {
    api.updateFlag.mockRejectedValue(new Error('Flag is deleted'))
    await renderLoaded()
    press(flagShape(1), 300, 200)
    moveTo(400, 400)
    release(400, 400)
    expect(api.updateFlag).not.toHaveBeenCalled()

    press(flagShape(1), 300, 200)
    moveTo(310, 210)
    release(310, 210)
    expect(await screen.findByText("Couldn't move flag #1: Flag is deleted")).toBeInTheDocument()
    expect(flagShape(1).querySelector('polygon')).toHaveAttribute('points', '275.00,175.00 325.00,175.00 325.00,225.00 275.00,225.00')
  })

  it('drags a just-placed flag while its shape is still armed', async () => {
    api.updateFlag.mockImplementation(async (id, body) => ({ ...flag(id, { display_order: 4, sketch_x: 640, sketch_y: 410 }), ...body }))
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    click(overlay(), 640, 410)
    expect(await screen.findByRole('button', { name: 'Flag #4' })).toHaveAttribute('aria-pressed', 'true')

    // A press on the new flag drags it rather than placing another
    press(flagShape(4), 640, 410)
    moveTo(700, 450)
    release(700, 450)
    await waitFor(() => expect(api.updateFlag).toHaveBeenCalledWith('new', { sketch_x: 700, sketch_y: 450 }))
    expect(api.createFlagOnPage).toHaveBeenCalledTimes(1)
    // Its anchor is the new place: a 5 ft square at 10 px/ft, centred on (700, 450)
    await waitFor(() => expect(flagShape(4).querySelector('polygon'))
      .toHaveAttribute('points', '675.00,425.00 725.00,425.00 725.00,475.00 675.00,475.00'))
    // The shape stays armed, and the empty page still places
    expect(screen.getByRole('button', { name: 'Rectangle' })).toHaveAttribute('aria-pressed', 'true')
    click(overlay(), 100, 100)
    await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalledTimes(2))
  })
})

describe('SketchWorkspace — calibrating', () => {
  it('takes two clicks, asks for the distance and sets the page scale to pixels / feet', async () => {
    const { onPageSaved } = await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Calibrate' }))
    expect(screen.getByRole('button', { name: 'Calibrate' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Click the first point/)).toBeInTheDocument()
    click(overlay(), 100, 100)
    // A click on a flag counts as a point while calibrating
    click(flagShape(1), 400, 500)
    expect(screen.getByTestId('calibration').querySelector('line')).toHaveAttribute('x2', '400')
    const dialog = screen.getByRole('dialog', { name: 'Calibrate scale' })
    expect(dialog).toHaveTextContent('The points are 500.0 px apart on page 1.')
    await userEvent.type(within(dialog).getByLabelText('Distance between them (ft)'), '25')
    expect(dialog).toHaveTextContent('Scale: 20.00 px/ft')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Set scale' }))
    expect(api.setPirPageScale).toHaveBeenCalledWith('page-1', 20)
    await waitFor(() => expect(onPageSaved).toHaveBeenCalledWith(expect.objectContaining({ scale_px_per_ft: 20 })))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Calibrate' })).toHaveAttribute('aria-pressed', 'false')
    expect(api.createFlagOnPage).not.toHaveBeenCalled()
  })

  it('cancels on Esc before the second click', async () => {
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Calibrate' }))
    click(overlay(), 100, 100)
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Calibrate' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByTestId('calibration')).not.toBeInTheDocument()
  })

  it('keeps a refused scale in its dialog', async () => {
    api.setPirPageScale.mockRejectedValue(new Error('scale must be a positive number'))
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Calibrate' }))
    click(overlay(), 0, 0)
    click(overlay(), 30, 40)
    const dialog = screen.getByRole('dialog', { name: 'Calibrate scale' })
    await userEvent.type(within(dialog).getByLabelText('Distance between them (ft)'), '5')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Set scale' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('scale must be a positive number')
  })
})

describe('SketchWorkspace — the fallback list', () => {
  it('lists every flag across the pages, read-only', async () => {
    await renderLoaded({ pages: PAGES })
    const list = screen.getByRole('region', { name: 'All flags' })
    const rows = within(list).getAllByRole('row').slice(1)
    expect(rows.map(row => row.textContent)).toEqual([
      '11Constructed 4"—Rectangle—25.00 SF25.00 SFYes—',
      '12Constructed 7"—Rectangle—25.00 SF25.00 SFYes—',
      `23Constructed 4"—Rectangle${MOCK_CONTRACT_ITEMS[0].item_no} — ${MOCK_CONTRACT_ITEMS[0].description}25.00 SF30.00 SFreportedYes—`,
    ])
    expect(within(list).queryByRole('button')).not.toBeInTheDocument()
    expect(within(list).queryByRole('textbox')).not.toBeInTheDocument()
  })

  it("scrolls to a flag's page and selects it there (Slice Y4b)", async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const { onPageVisible } = await renderLoaded({ pages: PAGES })
    const list = screen.getByRole('region', { name: 'All flags' })
    await userEvent.click(within(list).getAllByRole('row')[3])
    await waitFor(() => expect(onPageVisible).toHaveBeenCalledWith(2))
    expect(scrollTo).toHaveBeenCalled()
    expect(flagShape(3)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('complementary', { name: 'Flag #3' })).toBeInTheDocument()
  })

  it('says so when there are no flags', async () => {
    flags = []
    await renderLoaded()
    expect(screen.getByText(EMPTY_TEXT)).toBeInTheDocument()
  })
})

describe('SketchWorkspace — a reader (a demo user)', () => {
  it('disables the toolbar, Calibrate and the panel, and neither drags nor deletes', async () => {
    await renderLoaded({ writer: false })
    expect(screen.getByRole('button', { name: 'Rectangle' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Calibrate' })).toBeDisabled()
    expect(screen.queryByText(NO_SCALE_REASON)).not.toBeInTheDocument()

    click(flagShape(1), 300, 200)
    const panel = screen.getByRole('complementary', { name: 'Flag #1' })
    expect(within(panel).getByLabelText('Length (ft)')).toBeDisabled()
    expect(within(panel).queryByRole('button', { name: 'Delete flag' })).not.toBeInTheDocument()

    press(flagShape(1), 300, 200)
    moveTo(400, 400)
    release(400, 400)
    await userEvent.keyboard('{Delete}')
    expect(api.updateFlag).not.toHaveBeenCalled()
    expect(api.deleteFlag).not.toHaveBeenCalled()
  })
})

describe('SketchWorkspace — features, segments and non-assessable areas', () => {
  const feature = (id, pageId, extra = {}) => ({
    feature_id: id, pir_page_id: pageId, feature_type: 'hydrant', area_impact: 'marker_only', sketch_x: 50, sketch_y: 60, ...extra,
  })
  const segment = (id, pageId) => ({
    segment_id: id, pir_page_id: pageId, segment_type: 'curb_concrete', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
  })
  const area = (id, flagId, order) => ({
    non_assessable_area_id: id, flag_id: flagId, display_order: order, shape: 'rectangle', dimensions: { L: 1, W: 1 },
    sketch_x: 300, sketch_y: 200, rotation: 0, reason: 'driveway',
  })

  beforeEach(() => {
    flags[0].non_assessable_areas_count = 2
    api.listPirFeatures.mockResolvedValue([feature('ft-1', 'page-1'), feature('ft-2', 'page-2', { feature_type: 'pole' })])
    api.listPirSegments.mockResolvedValue([segment('sg-1', 'page-1'), segment('sg-2', 'page-2')])
    api.listFlagNonAssessableAreas.mockResolvedValue([area('na-1', 'f1', 1), area('na-2', 'f1', 2)])
  })

  it("reads the PIR's features and segments, and the areas of each flag that has some, and draws this page's", async () => {
    await renderLoaded()
    expect(api.listPirFeatures).toHaveBeenCalledWith(PIR.id)
    expect(api.listPirSegments).toHaveBeenCalledWith(PIR.id)
    expect(api.listFlagNonAssessableAreas).toHaveBeenCalledTimes(1)
    expect(api.listFlagNonAssessableAreas).toHaveBeenCalledWith('f1')
    const features = [...screen.getByTestId('features').querySelectorAll('[data-testid="feature"]')]
    expect(features.map(found => found.dataset.featureType)).toEqual(['hydrant'])
    expect(screen.getByTestId('segments').querySelectorAll('polyline[data-segment-type]')).toHaveLength(1)
    const labels = [...screen.getByTestId('non-assessable-areas').querySelectorAll('[data-area-label]')]
    expect(labels.map(found => found.dataset.areaLabel)).toEqual(['A1', 'A2'])
  })

  it("shows a failed read of a flag's areas as the load error, with Retry", async () => {
    api.listFlagNonAssessableAreas.mockRejectedValueOnce(new Error('Flag not found'))
    renderWorkspace()
    expect(await screen.findByText("Couldn't load the flags: Flag not found")).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await screen.findByRole('heading', { name: 'All flags' })
    expect(screen.getByTestId('non-assessable-areas').querySelectorAll('[data-area-label]')).toHaveLength(2)
  })

  it("lists the PIR's curb segments under the flags, every page's (Slice X.1)", async () => {
    await renderLoaded({ pages: PAGES })
    const table = screen.getByRole('table', { name: 'Curb segments' })
    expect(within(table).getAllByRole('row')).toHaveLength(3)
    expect(within(table).getAllByRole('row')[2]).toHaveTextContent(/^22Concrete curb/)
  })

  it("lets a writer report a segment's length in the table, and shows what it now counts (Slice X.2)", async () => {
    api.updateSegment.mockImplementation(async (id, body) => ({
      ...segment(id, 'page-1'), length_ft: 10, pay_item_id: null, reported_length_ft: body.reported_length_ft,
      effective_length_ft: body.reported_length_ft, is_overridden: true,
    }))
    await renderLoaded()
    const table = screen.getByRole('table', { name: 'Curb segments' })
    const [first] = within(table).getAllByRole('spinbutton', { name: 'Reported length (LF)' })
    await userEvent.type(first, '12.5')
    await userEvent.tab()
    await waitFor(() => expect(api.updateSegment).toHaveBeenCalledWith('sg-1', { reported_length_ft: 12.5 }))
    expect(await within(table).findByRole('button', { name: 'Clear override' })).toBeInTheDocument()
    expect(within(table).getAllByRole('spinbutton', { name: 'Reported length (LF)' })[0]).toHaveValue(12.5)
  })

  it('shows reported lengths read-only to a reader', async () => {
    api.listPirSegments.mockResolvedValue([{ ...segment('sg-1', 'page-1'), reported_length_ft: 7 }])
    await renderLoaded({ writer: false })
    const table = screen.getByRole('table', { name: 'Curb segments' })
    expect(within(table).queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('7.00 LF')
  })

  it('has no Curb segments table without segments', async () => {
    api.listPirSegments.mockResolvedValue([])
    await renderLoaded()
    expect(screen.queryByRole('heading', { name: 'Curb segments' })).not.toBeInTheDocument()
  })

  it("drops a deleted flag's areas from the page", async () => {
    await renderLoaded()
    await userEvent.click(flagShape(1))
    await userEvent.click(screen.getByRole('button', { name: 'Delete flag' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Flag #1' })).not.toBeInTheDocument())
    expect(screen.getByTestId('non-assessable-areas').querySelectorAll('[data-area-label]')).toHaveLength(0)
  })
})

describe('SketchWorkspace — the coming tool', () => {
  it('hides Auto-detect with AI until it ships, and has no import or bulk upload', async () => {
    await renderLoaded()
    expect(screen.queryByRole('button', { name: 'Auto-detect with AI' })).not.toBeInTheDocument()
    // The JSON importer is the admin's page now, and bulk upload sits on Site Info
    expect(screen.queryByRole('button', { name: 'Import SMART PIR' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Bulk upload PIRs' })).not.toBeInTheDocument()
  })
})

describe('SketchWorkspace — R1f: the flag to start with, and claims', () => {
  it('starts with the flag the URL names selected', async () => {
    await renderLoaded({ initialFlagId: 'f2' })
    expect(flagShape(2)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('complementary', { name: 'Flag #2' })).toBeInTheDocument()
  })

  it('opens the IDR that claimed a flag from its badge and from its panel', async () => {
    flags[0] = { ...flags[0], claimed_by_idr_id: 'idr-9', claimed_by_idr_number: '042', constructed_on: '2026-10-03' }
    const onOpenIdr = vi.fn()
    await renderLoaded({ onOpenIdr, initialFlagId: 'f1' })
    await userEvent.click(screen.getByRole('link', { name: /Open IDR 042/ }))
    expect(onOpenIdr).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1' }))
    await userEvent.click(within(screen.getByRole('complementary', { name: 'Flag #1' })).getByRole('button', { name: 'IDR 042' }))
    expect(onOpenIdr).toHaveBeenCalledTimes(2)
  })
})


describe('SketchWorkspace: the sidewalk strip (Slice Y1.5)', () => {
  // Around flag #1 (275..325, 175..225) and not flag #2 (775..825, 475..525); its property line is 200 px = 20.00 ft
  const STRIP = [{ x: 200, y: 150 }, { x: 400, y: 150 }, { x: 400, y: 300 }, { x: 200, y: 300 }]
  const saved = (flipped = [{ id: 'f2', display_order: 2 }], claimed = []) => ({
    status: 'success', message: 'saved',
    data: { pir_page_id: 'page-1', points: STRIP, source: 'manual', frontage_ft: 20, flipped, outside_claimed: claimed },
  })
  const drawStrip = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Sidewalk strip' }))
    STRIP.forEach(({ x, y }) => click(overlay(), x, y))
  }

  it('is off, with its reason, for a writer who is neither OE, RE nor admin', async () => {
    await renderLoaded()
    const button = screen.getByRole('button', { name: 'Sidewalk strip' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', 'Only an OE, an RE or an admin draws the sidewalk strip.')
  })

  it('is off on a page without a scale', async () => {
    await renderLoaded({ stripWriter: true, page: { ...PAGES[0], scale_px_per_ft: null } })
    expect(screen.getByRole('button', { name: 'Sidewalk strip' })).toHaveAttribute('title', "Set this page's scale to draw its sidewalk strip.")
  })

  it('tints the flags it would mark while drawing, and saves on Enter', async () => {
    api.putSidewalkStrip.mockResolvedValue(saved())
    await renderLoaded({ stripWriter: true })
    await drawStrip()
    expect(screen.getByText('4 points · 1 flag would be marked non-assessable')).toBeInTheDocument()
    expect(flagShape(2)).toHaveAttribute('data-would-flip', 'true')
    expect(flagShape(1)).not.toHaveAttribute('data-would-flip')
    fireEvent.keyDown(document, { key: 'Enter' })
    await waitFor(() => expect(api.putSidewalkStrip).toHaveBeenCalledWith('page-1', STRIP))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Sidewalk strip saved; 1 flag marked non-assessable (outside the strip).')
    // the marked flag is crossed out in place, and the strip is drawn with its frontage
    expect(within(flagShape(2)).getByTestId('non-assessable-cross')).toBeInTheDocument()
    expect(screen.getByTestId('sidewalk-strip')).toBeInTheDocument()
    expect(screen.getByText('Strip frontage 20.00 ft')).toBeInTheDocument()
  })

  it('says how many claimed flags outside it were left as they were', async () => {
    api.putSidewalkStrip.mockResolvedValue(saved([], [{ id: 'f2', display_order: 2, claimed_by_idr_id: 'idr-1' }]))
    await renderLoaded({ stripWriter: true })
    await drawStrip()
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Sidewalk strip saved; 0 flags marked non-assessable (outside the strip). 1 claimed flag is outside it but was not changed.')
  })

  it("doesn't tint a claimed flag", async () => {
    flags = [flag('f1'), flag('f2', { display_order: 2, sketch_x: 800, sketch_y: 500, claimed_by_idr_id: 'idr-1' })]
    await renderLoaded({ stripWriter: true })
    await drawStrip()
    expect(flagShape(2)).not.toHaveAttribute('data-would-flip')
  })

  it('drops the strip on Esc, saving nothing', async () => {
    await renderLoaded({ stripWriter: true })
    await drawStrip()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByTestId('strip-drawing')).not.toBeInTheDocument()
    expect(api.putSidewalkStrip).not.toHaveBeenCalled()
  })

  it("refuses a strip whose edges cross, in the backend's words, saving nothing", async () => {
    await renderLoaded({ stripWriter: true })
    await userEvent.click(screen.getByRole('button', { name: 'Sidewalk strip' }))
    ;[[200, 150], [400, 300], [400, 150], [200, 250]].forEach(([x, y]) => click(overlay(), x, y))
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(await screen.findByRole('alert')).toHaveTextContent("A sidewalk strip's edges must not cross")
    expect(api.putSidewalkStrip).not.toHaveBeenCalled()
  })

  it("draws the page's saved strip, hides it, and clears it after asking, warning that marked flags stay", async () => {
    flags = [flag('f1'), flag('f2', { display_order: 2, sketch_x: 800, sketch_y: 500, surveyed_is_assessable: false,
      surveyed_non_assessable_reason: 'outside_property_line' })]
    api.getPageTitleBlock.mockResolvedValue({ sidewalk_strip_points: STRIP })
    api.putSidewalkStrip.mockResolvedValue({ status: 'success', message: 'cleared', data: { points: null } })
    await renderLoaded({ stripWriter: true })
    expect(await screen.findByTestId('sidewalk-strip')).toBeInTheDocument()
    expect(api.getPageTitleBlock).toHaveBeenCalledWith('page-1')
    await userEvent.click(screen.getByRole('button', { name: 'Hide strip' }))
    expect(screen.queryByTestId('sidewalk-strip')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear strip' }))
    const dialog = screen.getByRole('dialog', { name: 'Clear the sidewalk strip?' })
    expect(dialog).toHaveTextContent('stay non-assessable')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Clear strip' }))
    await waitFor(() => expect(api.putSidewalkStrip).toHaveBeenCalledWith('page-1', null))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Sidewalk strip cleared. 1 flag it marked stays non-assessable: open the flag editor to revert each.')
  })

  it('shows a reader the saved strip, with no Clear', async () => {
    api.getPageTitleBlock.mockResolvedValue({ sidewalk_strip_points: STRIP })
    await renderLoaded({ writer: false })
    expect(await screen.findByTestId('sidewalk-strip')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear strip' })).not.toBeInTheDocument()
  })
})

describe('SketchWorkspace — bundles and curbs (Slice Y4a)', () => {
  const ctrlPress = (target, x, y) => fireEvent.pointerDown(target, { clientX: x, clientY: y, button: 0, pointerId: 1, ctrlKey: true })
  const BUNDLE = {
    measurement_id: 'm1', outer_dimensions: { rectangles: [{ L: 10, W: 5 }] }, outer_area: 50, deductions: [],
    needs_remeasure: false, surveyed_thickness: '4in', surveyed_is_assessable: true, frozen: false, created_at: '2026-10-29T10:00:00Z',
    members: [{ flag_id: 'f1', display_order: 1, area_share_fraction: 0.5, quantity: 25 },
      { flag_id: 'f4', display_order: 4, area_share_fraction: 0.5, quantity: 25 }],
  }

  beforeEach(() => {
    // f4 sits just right of f1 (5 ft at 10 px/ft): they share an edge
    flags = [flag('f1'), flag('f4', { display_order: 4, sketch_x: 350 })]
    api.getMeasurement.mockResolvedValue(BUNDLE)
  })

  it('Ctrl-click selects several flags and bundles them from the toolbar', async () => {
    api.bundleFlags.mockResolvedValue(BUNDLE)
    await renderLoaded({ bundleWriter: true })
    click(flagShape(1), 300, 200)
    expect(screen.getByRole('button', { name: /Bundle flags/ })).toBeDisabled()
    ctrlPress(flagShape(4), 350, 200)
    expect(screen.getByTestId('multi-selection')).toHaveTextContent('2 flags selected (#1, #4)')
    await userEvent.click(screen.getByRole('button', { name: 'Bundle flags (2)' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Rectangle A length (ft)'), '10')
    await userEvent.type(within(dialog).getByLabelText('Rectangle A width (ft)'), '5')
    flags = flags.map(f => ({ ...f, bundled: true, measurement_id: 'm1' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bundle' }))
    expect(api.bundleFlags).toHaveBeenCalledWith('page-1', ['f1', 'f4'], [{ L: 10, W: 5 }])
    expect(await screen.findByTestId('bundle-panel')).toBeInTheDocument()
    expect(api.listFlags).toHaveBeenCalledTimes(2) // read again: the flags now carry their bundle
    expect(screen.getByRole('button', { name: 'Bundle M1' })).toBeInTheDocument()
  })

  it('keeps the bundle window open until the flags are read again, and closes it even when they cannot be (Phase 2c)', async () => {
    api.bundleFlags.mockResolvedValue(BUNDLE)
    await renderLoaded({ bundleWriter: true })
    click(flagShape(1), 300, 200)
    ctrlPress(flagShape(4), 350, 200)
    await userEvent.click(screen.getByRole('button', { name: 'Bundle flags (2)' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Rectangle A length (ft)'), '10')
    await userEvent.type(within(dialog).getByLabelText('Rectangle A width (ft)'), '5')
    let fail
    api.listFlags.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bundle' }))
    await waitFor(() => expect(fail).toBeDefined())
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Saving…' })).toBeDisabled()
    fail(new Error('offline'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText(/Couldn't read the flags again: offline/)).toBeInTheDocument()
  })

  it("won't bundle a corner quadrant, saying why (Slice Y5)", async () => {
    flags = [flag('f1'), flag('f4', { display_order: 4, sketch_x: 350, shape: 'corner_quadrant',
      dimensions: { H: 2, C: 8, R1: 6, R2: 6, A: 0, B: 0 } })]
    await renderLoaded({ bundleWriter: true })
    click(flagShape(1), 300, 200)
    ctrlPress(flagShape(4), 350, 200)
    const button = screen.getByRole('button', { name: /Bundle flags/ })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', BUNDLE_CORNER_QUADRANT)
    expect(screen.getByTestId('multi-selection')).toHaveTextContent("Corner-quadrant flags can't be bundled.")
  })

  it("won't bundle an existing flag, saying why (pilot sweep #3)", async () => {
    flags = [flag('f1'), flag('f4', { display_order: 4, sketch_x: 350, is_existing: true })]
    await renderLoaded({ bundleWriter: true })
    click(flagShape(1), 300, 200)
    ctrlPress(flagShape(4), 350, 200)
    const button = screen.getByRole('button', { name: /Bundle flags/ })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', BUNDLE_EXISTING)
  })

  it('Ctrl-click takes a flag back out of the selection', async () => {
    await renderLoaded({ bundleWriter: true })
    click(flagShape(1), 300, 200)
    ctrlPress(flagShape(4), 350, 200)
    ctrlPress(flagShape(4), 350, 200)
    expect(flagShape(4)).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByTestId('multi-selection')).not.toBeInTheDocument()
  })

  it("a bundle's label opens its panel for an OE, an RE or an admin", async () => {
    flags = flags.map(f => ({ ...f, bundled: true, measurement_id: 'm1' }))
    await renderLoaded({ bundleWriter: true })
    press(screen.getByRole('button', { name: 'Bundle M1' }), 325, 200)
    expect(await screen.findByRole('heading', { name: 'Bundle M1' })).toBeInTheDocument()
    expect(api.getMeasurement).toHaveBeenCalledWith('m1')
  })

  it('anyone else sees a bundled flag as bundled, without the bundle button or its panel', async () => {
    flags = flags.map(f => ({ ...f, bundled: true, measurement_id: 'm1' }))
    await renderLoaded({ bundleWriter: false })
    expect(screen.queryByRole('button', { name: /Bundle flags/ })).not.toBeInTheDocument()
    click(flagShape(1), 300, 200)
    expect(screen.getByTestId('flag-bundle-line')).toHaveTextContent(BUNDLE_LINE_READER)
    expect(api.getMeasurement).not.toHaveBeenCalled()
  })

  it('draws a curb: clicks add points, Finish saves it with its type and pay item', async () => {
    api.createSegment.mockImplementation(async (pageId, body) => ({ segment_id: 'sg-new', pir_page_id: pageId,
      length_ft: 10, reported_length_ft: null, length_delta_reason: null, ...body }))
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Curb type and pay item' }))
    await userEvent.selectOptions(screen.getByLabelText('Curb type'), 'curb_granite')
    await userEvent.click(screen.getByRole('button', { name: 'Draw curb' }))
    press(overlay(), 100, 600)
    press(overlay(), 200, 600)
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }))
    expect(api.createSegment).toHaveBeenCalledWith('page-1', { segment_type: 'curb_granite',
      points: [{ x: 100, y: 600 }, { x: 200, y: 600 }], pay_item_id: null })
    expect(await screen.findByTestId('segment-panel')).toBeInTheDocument()
  })

  it('a click on a curb opens its panel', async () => {
    api.listPirSegments.mockResolvedValue([{ segment_id: 'sg-1', pir_page_id: 'page-1', segment_type: 'curb_concrete',
      points: [{ x: 100, y: 700 }, { x: 400, y: 700 }], length_ft: 30, pay_item_id: null, reported_length_ft: null }])
    await renderLoaded()
    press(screen.getByRole('button', { name: 'Curb: Concrete curb' }), 200, 700)
    expect(await screen.findByTestId('segment-panel')).toHaveTextContent('Drawn length 30.00 LF')
  })
})

describe('SketchWorkspace — the scrollable page stack (Slice Y4b)', () => {
  const A1 = { match_line_id: 'a1', pir_id: PIR.id, pir_page_id: 'page-1', page_number: 1, label: 'A', x1: 100, y1: 700, x2: 1100, y2: 700 }
  const A2 = { match_line_id: 'a2', pir_id: PIR.id, pir_page_id: 'page-2', page_number: 2, label: 'A', x1: 100, y1: 50, x2: 1100, y2: 50 }
  let scrollTo

  beforeEach(() => {
    scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  it('draws every page under its own header, each with its own flags, Rotate and Set scale', async () => {
    const { onRotate, onSetScale } = await renderLoaded({ pages: [page(1), page(2, { scale_px_per_ft: 12.5 })] })
    expect(screen.getAllByTestId('page-box')).toHaveLength(2)
    expect(within(screen.getByTestId('page-header-1')).getByText('Page 1 of 2')).toBeInTheDocument()
    expect(within(screen.getByTestId('page-header-2')).getByText('Scale: 12.5 px/ft')).toBeInTheDocument()
    const second = screen.getByRole('region', { name: 'Page 2' })
    expect(within(second).getByRole('button', { name: 'Flag #3' })).toBeInTheDocument()
    expect(within(second).queryByRole('button', { name: 'Flag #1' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Rotate page 2' }))
    expect(onRotate).toHaveBeenCalledWith(expect.objectContaining({ pir_page_id: 'page-2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Set the scale of page 1' }))
    expect(onSetScale).toHaveBeenCalledWith(expect.objectContaining({ pir_page_id: 'page-1' }))
  })

  it('keeps the toolbar and the panel sticky', async () => {
    await renderLoaded({ pages: PAGES })
    expect(screen.getByTestId('sketch-toolbar')).toHaveClass('sticky', 'top-0')
    expect(screen.getByTestId('sketch-panel')).toHaveClass('lg:sticky')
  })

  it('opens scrolled to the page asked for, and reports it once there', async () => {
    const { onPageVisible } = await renderLoaded({ pages: PAGES, initialPageNumber: 2 })
    await waitFor(() => expect(onPageVisible).toHaveBeenCalledWith(2))
    expect(scrollTo).toHaveBeenCalled()
  })

  it('stays put on page 1', async () => {
    const { onPageVisible } = await renderLoaded({ pages: PAGES })
    expect(scrollTo).not.toHaveBeenCalled()
    expect(onPageVisible).not.toHaveBeenCalled()
  })

  it('scrolls with ] and [ and the number keys, not with a modifier held', async () => {
    const pages = [page(1), page(2), page(3)]
    const { onPageVisible } = await renderLoaded({ pages })
    await userEvent.keyboard(']')
    await waitFor(() => expect(onPageVisible).toHaveBeenLastCalledWith(2))
    await userEvent.keyboard('3')
    await waitFor(() => expect(onPageVisible).toHaveBeenLastCalledWith(3))
    await userEvent.keyboard('[[')
    await waitFor(() => expect(onPageVisible).toHaveBeenLastCalledWith(2))
    await userEvent.keyboard('9') // no page 9
    expect(onPageVisible).toHaveBeenCalledTimes(3)

    await userEvent.keyboard('{Control>}]{/Control}') // a modifier: not a page key
    expect(onPageVisible).toHaveBeenCalledTimes(3)
  })

  it('refuses to bundle flags on more than one page, saying why', async () => {
    await renderLoaded({ pages: PAGES, bundleWriter: true })
    press(flagShape(1), 300, 200)
    fireEvent.pointerUp(screen.getAllByTestId('sketch-overlay')[0], { clientX: 300, clientY: 200, pointerId: 1 })
    fireEvent.pointerDown(flagShape(3), { clientX: 300, clientY: 200, button: 0, pointerId: 1, ctrlKey: true })
    expect(screen.getByTestId('multi-selection')).toHaveTextContent('2 flags selected')
    const button = screen.getByRole('button', { name: /Bundle flags/ })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('title', BUNDLE_CROSS_PAGE)
  })

  it("reads the PIR's match lines and captions each with its partner page", async () => {
    api.listPirMatchLines.mockResolvedValue([A1, A2])
    await renderLoaded({ pages: PAGES })
    expect(api.listPirMatchLines).toHaveBeenCalledWith(PIR.id)
    expect(within(screen.getByRole('region', { name: 'Page 1' })).getByRole('button', { name: /SEE PAGE 2/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Page 2' })).getByRole('button', { name: /SEE PAGE 1/ })).toBeInTheDocument()
  })

  it("draws the pages without lines when they can't be read", async () => {
    api.listPirMatchLines.mockRejectedValue(new Error('boom'))
    await renderLoaded({ pages: PAGES })
    expect(screen.queryByRole('button', { name: /MATCH LINE/ })).not.toBeInTheDocument()
    expect(flagShape(1)).toBeInTheDocument()
  })

  it("a caption scrolls to its partner line, centred, reports the page and lights the partner's caption a moment", async () => {
    api.listPirMatchLines.mockResolvedValue([A1, A2])
    const { onPageVisible } = await renderLoaded({ pages: PAGES })
    const captionText = (id) => document.querySelector(`[data-match-caption="${id}"] text`)
    await userEvent.click(screen.getByRole('button', { name: /SEE PAGE 2/ }))
    await waitFor(() => expect(onPageVisible).toHaveBeenCalledWith(2))
    expect(scrollTo).toHaveBeenCalled()
    expect(captionText('a2')).toHaveAttribute('fill', '#d97706')
    expect(captionText('a1')).toHaveAttribute('fill', '#111827')
    await waitFor(() => expect(captionText('a2')).toHaveAttribute('fill', '#111827'), { timeout: 2500 })
  })
})

describe('SketchWorkspace — the page in view (Slice Y4b)', () => {
  let report // the observer's callback
  const section = (number) => document.querySelector(`section[data-page-number="${number}"]`)
  const cross = (number, isIntersecting) => act(() => report([{ target: section(number), isIntersecting }]))

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback) { report = callback }
      observe() {}
      disconnect() {}
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports the page across the line, and the first page once above it', async () => {
    const { onPageVisible } = await renderLoaded({ pages: [page(1), page(2), page(3)] })
    cross(2, true)
    expect(onPageVisible).toHaveBeenLastCalledWith(2)
    cross(2, false) // between pages: page 2 stands
    expect(onPageVisible).toHaveBeenCalledTimes(1)
    cross(3, true)
    expect(onPageVisible).toHaveBeenLastCalledWith(3)
    // Back above the first page: its top below the line
    const rect = section(1).getBoundingClientRect
    section(1).getBoundingClientRect = () => ({ top: window.innerHeight, left: 0, width: 0, height: 0, right: 0, bottom: 0 })
    cross(3, false)
    expect(onPageVisible).toHaveBeenLastCalledWith(1)
    section(1).getBoundingClientRect = rect
  })

  it('reports nothing before the flags are read and the page asked for is reached', async () => {
    let read
    api.listFlags.mockImplementation(() => new Promise(resolve => { read = resolve }))
    const { onPageVisible } = renderWorkspace({ pages: [page(1), page(2), page(3)], initialPageNumber: 3 })
    await waitFor(() => expect(section(2)).toBeInTheDocument())
    cross(2, true)
    expect(onPageVisible).not.toHaveBeenCalled()
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await act(async () => read(structuredClone(flags)))
    await waitFor(() => expect(onPageVisible).toHaveBeenCalledWith(3))
    expect(onPageVisible).toHaveBeenCalledTimes(1)
  })
})


describe("SketchWorkspace — detectable warning units (pilot sweep #3 D')", () => {
  const placed = (body) => ({ feature_id: 'dwu-1', pir_page_id: 'page-1', label: null, pay_item_id: 'ci-2',
    computed_quantity: 8, quantity: 8, claimed_by_idr_id: null, constructed_on: null, ...body })

  it("places a 2' x 4' DWU where the page is clicked and opens its panel", async () => {
    api.createFeature.mockImplementation(async (pageId, body) => placed(body))
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'DWU' }))
    click(overlay(), 640, 410)
    await waitFor(() => expect(api.createFeature).toHaveBeenCalled())
    expect(api.createFeature).toHaveBeenCalledWith('page-1', {
      feature_type: 'detectable_warning', area_impact: 'marker_only', sketch_x: 640, sketch_y: 410, rotation: 0,
      shape: 'rectangle', dimensions: { L: 2, W: 4 },
    })
    expect(await screen.findByTestId('dwu-panel')).toBeInTheDocument()
    expect(screen.getByLabelText('Pay item')).toHaveValue('ci-2')
    expect(api.createFlagOnPage).not.toHaveBeenCalled()
  })

  it('opens a DWU already drawn when it is clicked', async () => {
    api.listPirFeatures.mockResolvedValue([placed({ feature_type: 'detectable_warning', area_impact: 'marker_only',
      sketch_x: 600, sketch_y: 400, rotation: 0, shape: 'rectangle', dimensions: { L: 2, W: 4 } })])
    await renderLoaded()
    press(screen.getByRole('button', { name: "Detectable warning unit: DWU 2'×4'" }), 600, 400)
    expect(await screen.findByTestId('dwu-panel')).toBeInTheDocument()
  })

  it('shows a refused placement', async () => {
    api.createFeature.mockRejectedValue(new Error('Page is deleted'))
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'DWU' }))
    click(overlay(), 640, 410)
    expect(await screen.findByText("Couldn't place the DWU: Page is deleted")).toBeInTheDocument()
  })
})


describe('SketchWorkspace — moving and turning a DWU (pilot sweep #3 D\')', () => {
  const DWU = {
    feature_id: 'dwu-1', pir_page_id: 'page-1', feature_type: 'detectable_warning', area_impact: 'marker_only',
    sketch_x: 600, sketch_y: 400, rotation: 0, shape: 'rectangle', dimensions: { L: 2, W: 4 }, label: null,
    pay_item_id: 'ci-2', computed_quantity: 8, quantity: 8, claimed_by_idr_id: null, constructed_on: null,
    updated_at: '2026-12-10T12:00:00Z',
  }
  const dwuButton = () => screen.getByRole('button', { name: /^Detectable warning unit: / })
  const dwuOutline = () => dwuButton().querySelector('[data-testid="feature"] polygon')
  const handleCircle = () => screen.getByTestId('dwu-rotate-handle').querySelector('circle')

  beforeEach(() => {
    api.listPirFeatures.mockResolvedValue([structuredClone(DWU)])
    api.updateFeature.mockImplementation(async (id, body) => ({ ...DWU, ...body, updated_at: '2026-12-10T12:05:00Z' }))
  })

  it('drags a DWU to a new place, the outline following the pointer, and saves it on release', async () => {
    await renderLoaded()
    const before = dwuOutline().getAttribute('points')
    press(dwuButton(), 600, 400)
    moveTo(650, 430)
    expect(dwuButton()).toHaveAttribute('data-dragging', 'true')
    expect(dwuOutline().getAttribute('points')).not.toBe(before)
    expect(api.updateFeature).not.toHaveBeenCalled() // nothing saved while dragging
    release(650, 430)
    await waitFor(() => expect(api.updateFeature).toHaveBeenCalledWith('dwu-1', { sketch_x: 650, sketch_y: 430 }))
    expect(screen.getByTestId('dwu-panel')).toBeInTheDocument()
  })

  it('saves nothing for a press without a move', async () => {
    await renderLoaded()
    click(dwuButton(), 600, 400)
    expect(await screen.findByTestId('dwu-panel')).toBeInTheDocument()
    expect(api.updateFeature).not.toHaveBeenCalled()
  })

  it('puts it back on Esc while dragging', async () => {
    await renderLoaded()
    const before = dwuOutline().getAttribute('points')
    press(dwuButton(), 600, 400)
    moveTo(700, 500)
    await userEvent.keyboard('{Escape}')
    expect(dwuOutline().getAttribute('points')).toBe(before)
    release(700, 500)
    expect(api.updateFeature).not.toHaveBeenCalled()
  })

  it('puts a refused move back and says why', async () => {
    api.updateFeature.mockRejectedValue(new Error('DWU is deleted'))
    await renderLoaded()
    const before = dwuOutline().getAttribute('points')
    press(dwuButton(), 600, 400)
    moveTo(650, 430)
    release(650, 430)
    expect(await screen.findByText("Couldn't move the DWU: DWU is deleted")).toBeInTheDocument()
    expect(dwuOutline().getAttribute('points')).toBe(before)
  })

  it('shows the rotation handle above the selected DWU only, centred over its top edge', async () => {
    await renderLoaded()
    expect(screen.queryByTestId('dwu-rotate-handle')).not.toBeInTheDocument()
    click(dwuButton(), 600, 400)
    await screen.findByTestId('dwu-panel')
    expect(Number(handleCircle().getAttribute('cx'))).toBeCloseTo(600)
    expect(Number(handleCircle().getAttribute('cy'))).toBeLessThan(380) // above the top edge (400 - 4 ft x 10 / 2)
  })

  it('turns the DWU about its centre with the handle, and saves the rotation on release', async () => {
    await renderLoaded()
    click(dwuButton(), 600, 400)
    await screen.findByTestId('dwu-panel')
    const cx = Number(handleCircle().getAttribute('cx'))
    const cy = Number(handleCircle().getAttribute('cy'))
    press(screen.getByTestId('dwu-rotate-handle'), cx, cy)
    moveTo(700, 400) // straight to the right of the centre: a quarter turn clockwise
    expect(screen.getByTestId('dwu-rotate-handle')).toHaveAttribute('data-rotating', 'true')
    expect(api.updateFeature).not.toHaveBeenCalled()
    release(700, 400)
    await waitFor(() => expect(api.updateFeature).toHaveBeenCalledWith('dwu-1', { rotation: 90 }))
    // The panel's numeric input stays, and shows the turn
    expect(await screen.findByLabelText('Rotation (degrees)')).toHaveValue(90)
  })

  it('turns past straight up to a rotation within 0-360', async () => {
    await renderLoaded()
    click(dwuButton(), 600, 400)
    await screen.findByTestId('dwu-panel')
    const cx = Number(handleCircle().getAttribute('cx'))
    const cy = Number(handleCircle().getAttribute('cy'))
    press(screen.getByTestId('dwu-rotate-handle'), cx, cy)
    moveTo(500, 400) // to the left: a quarter turn the other way
    release(500, 400)
    await waitFor(() => expect(api.updateFeature).toHaveBeenCalledWith('dwu-1', { rotation: 270 }))
  })

  it("gives a reader neither drag nor handle", async () => {
    await renderLoaded({ writer: false })
    press(dwuButton(), 600, 400)
    moveTo(650, 430)
    release(650, 430)
    expect(await screen.findByTestId('dwu-panel')).toBeInTheDocument()
    expect(screen.queryByTestId('dwu-rotate-handle')).not.toBeInTheDocument()
    expect(api.updateFeature).not.toHaveBeenCalled()
  })

  it('leaves other features, and flags, without a handle', async () => {
    api.listPirFeatures.mockResolvedValue([{ ...DWU, feature_id: 'tp-1', feature_type: 'tree_pit', shape: 'circle',
      dimensions: { r: 1 } }])
    await renderLoaded()
    expect(screen.queryByRole('button', { name: /^Detectable warning unit: / })).not.toBeInTheDocument()
    click(flagShape(1), 300, 200)
    expect(screen.queryByTestId('dwu-rotate-handle')).not.toBeInTheDocument()
  })
})

describe('SketchWorkspace — bulk measurement (Slice Bulk Measurement A)', () => {
  const shiftPress = (target, x, y) => fireEvent.pointerDown(target, { clientX: x, clientY: y, button: 0, pointerId: 1, shiftKey: true })
  const ctrlPress = (target, x, y) => fireEvent.pointerDown(target, { clientX: x, clientY: y, button: 0, pointerId: 1, ctrlKey: true })
  // Seven flags on page 1, in a row 60 px apart, then one on page 2
  const row = () => [
    ...[1, 2, 3, 4, 5, 6, 7].map(n => flag(`f${n}`, { display_order: n, sketch_x: 60 * n, sketch_y: 200 })),
    flag('f8', { display_order: 8, pir_page_id: 'page-2', sketch_x: 300, sketch_y: 200 }),
  ]
  const shape = (n) => flagShape(n)
  const at = (n) => [60 * n, 200]
  // A plain click with several pages drawn (each page has its own overlay)
  const pick = (n) => {
    press(shape(n), ...at(n))
    fireEvent.pointerUp(screen.getAllByTestId('sketch-overlay')[0], { clientX: at(n)[0], clientY: 200, pointerId: 1 })
  }

  it('a new flag inherits the last saved flag, and an edit carries forward to the next', async () => {
    flags = []
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    click(overlay(), 300, 200)
    await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalledTimes(1))
    expect(api.createFlagOnPage.mock.calls[0][1].classification).toBe('constructed_4') // the first: the defaults
    // Edit it to 7" in the panel
    await userEvent.click(await screen.findByRole('radio', { name: 'Constructed 7"' }))
    await waitFor(() => expect(api.updateFlag).toHaveBeenCalledWith('new', { classification: 'constructed_7' }))
    // The next one starts as 7"
    click(overlay(), 700, 500)
    await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalledTimes(2))
    expect(api.createFlagOnPage.mock.calls[1][1]).toMatchObject({ display_order: 2, classification: 'constructed_7', sketch_x: 700 })
  })

  it("starts blank on a fresh load even when the PIR has flags", async () => {
    flags = row()
    await renderLoaded()
    await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    click(overlay(), 1000, 600)
    await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalled())
    expect(api.createFlagOnPage.mock.calls[0][1]).toMatchObject({ classification: 'constructed_4', surveyed_mark: 'number_only' })
  })

  it('Apply template waits for a selection, and changes every selected flag in one call', async () => {
    flags = row()
    await renderLoaded({ pages: PAGES })
    expect(screen.queryByRole('button', { name: /Apply template/ })).not.toBeInTheDocument()
    pick(1)
    ctrlPress(shape(2), ...at(2))
    ctrlPress(shape(3), ...at(3))
    expect(screen.getByTestId('selection-count')).toHaveTextContent('3 flags selected (3 on this page)')
    await userEvent.click(screen.getByRole('button', { name: /Apply template/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Driveway 5×5×7"/ }))
    await waitFor(() => expect(api.updateFlags).toHaveBeenCalledTimes(1))
    expect(api.updateFlags).toHaveBeenCalledWith(PIR.id, ['f1', 'f2', 'f3'],
      expect.objectContaining({ classification: 'constructed_7', shape: 'rectangle', dimensions: { L: 5, W: 5 } }))
    expect(api.updateFlag).not.toHaveBeenCalled()
    expect(await screen.findByText('Driveway 5×5×7" applied to 3 flags.')).toBeInTheDocument()
    // The selection stays
    expect(screen.getByTestId('selection-count')).toHaveTextContent('3 flags selected')
    expect(shape(2)).toHaveAttribute('aria-pressed', 'true')
  })

  it('applies to 5 without asking, and asks first for 6', async () => {
    flags = row()
    await renderLoaded()
    click(shape(1), ...at(1))
    shiftPress(shape(5), ...at(5))
    await userEvent.click(screen.getByRole('button', { name: /Apply template/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Standard/ }))
    await waitFor(() => expect(api.updateFlags).toHaveBeenCalledTimes(1))
    expect(api.updateFlags.mock.calls[0][1]).toHaveLength(5)
    await screen.findByText(/applied to 5 flags/)
    expect(screen.queryByRole('group', { name: 'Confirm template' })).not.toBeInTheDocument()

    api.updateFlags.mockClear()
    shiftPress(shape(6), ...at(6))
    await userEvent.click(screen.getByRole('button', { name: /Apply template/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Non-assessable X/ }))
    const confirm = screen.getByRole('group', { name: 'Confirm template' })
    expect(confirm).toHaveTextContent('Apply Non-assessable X to 6 flags?')
    expect(api.updateFlags).not.toHaveBeenCalled()
    await userEvent.click(within(confirm).getByRole('button', { name: 'Apply' }))
    await waitFor(() => expect(api.updateFlags).toHaveBeenCalledTimes(1))
    expect(api.updateFlags).toHaveBeenCalledWith(PIR.id, expect.arrayContaining(['f1', 'f6']), expect.objectContaining({ surveyed_mark: 'cross', surveyed_is_assessable: false }))
  })

  it('a refusal changes none of them and names the flag', async () => {
    flags = row()
    api.updateFlags.mockRejectedValue(new Error('Flag #3: This flag is claimed; unlock its IDR first: IDR 003'))
    await renderLoaded()
    click(shape(1), ...at(1))
    shiftPress(shape(5), ...at(5))
    await userEvent.click(screen.getByRole('button', { name: /Apply template/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Driveway/ }))
    expect(await screen.findByText(
      'Couldn\'t apply Driveway 5×5×7" : Flag #3: This flag is claimed; unlock its IDR first: IDR 003. No flag was changed.'.replace(' :', ':'),
    )).toBeInTheDocument()
    expect(screen.getByTestId('selection-count')).toHaveTextContent('5 flags selected')
  })

  it('Shift-click selects the range by display order; Esc and a click on empty page clear it', async () => {
    flags = row()
    await renderLoaded()
    click(shape(2), ...at(2))
    shiftPress(shape(5), ...at(5))
    expect([2, 3, 4, 5].map(n => shape(n).getAttribute('aria-pressed'))).toEqual(['true', 'true', 'true', 'true'])
    expect(shape(1)).toHaveAttribute('aria-pressed', 'false')
    expect(shape(3).querySelector('[data-testid="selection-outline"]')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByTestId('selection-count')).not.toBeInTheDocument()

    click(shape(2), ...at(2))
    ctrlPress(shape(4), ...at(4))
    click(overlay(), 1100, 700)
    expect(screen.queryByTestId('selection-count')).not.toBeInTheDocument()
  })

  it('Esc disarms an armed shape before it clears the selection', async () => {
    flags = row()
    await renderLoaded()
    click(shape(1), ...at(1))
    await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Rectangle' })).toHaveAttribute('aria-pressed', 'false')
    expect(shape(1)).toHaveAttribute('aria-pressed', 'true')
    await userEvent.keyboard('{Escape}')
    expect(shape(1)).toHaveAttribute('aria-pressed', 'false')
  })

  it('the selection spans pages, counted against the page in view', async () => {
    flags = row()
    await renderLoaded({ pages: PAGES })
    pick(1)
    ctrlPress(shape(2), ...at(2))
    ctrlPress(shape(8), 300, 200) // on page 2
    expect(screen.getByTestId('selection-count')).toHaveTextContent('3 flags selected (2 on this page)')
    expect(shape(1)).toHaveAttribute('aria-pressed', 'true')
    expect(shape(8)).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.queryByTestId('selection-count')).not.toBeInTheDocument()
  })

  // Slice Bulk Measurement B
  const menu = () => screen.queryByRole('menu', { name: 'Flag templates' })
  const SAVED = [
    { template_id: 't1', scope: 'user', project_id: null, name: 'My usual', patch: { surveyed_thickness: '7in' }, can_edit: true, created_by_name: 'A' },
    { template_id: 't2', scope: 'project', project_id: 'HWS0023', name: 'Curb side', patch: { defect_codes: ['1'] }, can_edit: false, created_by_name: 'B' },
  ]

  it('T opens the menu on its first item and 2 applies the second; the pages stay put', async () => {
    flags = row()
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const { onPageVisible } = await renderLoaded({ pages: PAGES })
    await userEvent.keyboard('t')
    expect(menu()).not.toBeInTheDocument()
    expect(await screen.findByText('Select one or more flags to apply a template.')).toBeInTheDocument()
    pick(1)
    await userEvent.keyboard('t')
    expect(screen.getByRole('menuitem', { name: /Standard/ })).toHaveFocus()
    await userEvent.keyboard('9') // none: nothing happens, and the page doesn't scroll
    expect(menu()).toBeInTheDocument()
    await userEvent.keyboard('2')
    await waitFor(() => expect(api.updateFlags).toHaveBeenCalledWith(PIR.id, ['f1'], expect.objectContaining({ classification: 'constructed_7' })))
    expect(menu()).not.toBeInTheDocument()
    expect(onPageVisible).not.toHaveBeenCalled()
    await userEvent.keyboard('2') // with the menu closed it is a page key again
    await waitFor(() => expect(onPageVisible).toHaveBeenLastCalledWith(2))
  })

  it('Esc closes the menu and keeps the selection; T typed in a field is a letter', async () => {
    flags = row()
    await renderLoaded()
    click(shape(1), ...at(1))
    await userEvent.keyboard('t{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: /Driveway/ })).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    expect(menu()).not.toBeInTheDocument()
    expect(shape(1)).toHaveAttribute('aria-pressed', 'true')
    await userEvent.type(screen.getByLabelText('Length (ft)'), 't')
    expect(menu()).not.toBeInTheDocument()
  })

  it("lists the saved templates with their scope, applies one, and offers Edit and Delete only on what one may change", async () => {
    flags = row()
    api.listFlagTemplates.mockResolvedValue(SAVED)
    await renderLoaded()
    expect(api.listFlagTemplates).not.toHaveBeenCalled() // read when first opened
    click(shape(1), ...at(1))
    await userEvent.keyboard('t')
    const mine = await screen.findByRole('menuitem', { name: /^My usual/ })
    expect(mine).toHaveTextContent('Personal')
    expect(screen.getByRole('menuitem', { name: /^Curb side/ })).toHaveTextContent('Project')
    expect(screen.getByRole('menuitem', { name: 'Delete My usual' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Delete Curb side' })).not.toBeInTheDocument()
    await userEvent.click(mine)
    await waitFor(() => expect(api.updateFlags).toHaveBeenCalledWith(PIR.id, ['f1'], { surveyed_thickness: '7in' }))
  })

  it('saves the one selected flag as a template; sharing is offered to an OE, an RE or an admin only', async () => {
    flags = row()
    api.createFlagTemplate.mockRejectedValueOnce(new Error('A template of this name already exists in this scope'))
      .mockResolvedValueOnce({ ...SAVED[1], name: 'Standard pilot' })
    const { unmount } = await renderLoaded()
    click(shape(1), ...at(1))
    await userEvent.keyboard('t')
    await userEvent.click(screen.getByRole('menuitem', { name: /Save selection as template/ }))
    expect(screen.queryByRole('radio', { name: /Everyone on HWS0023/ })).not.toBeInTheDocument()
    unmount()

    await renderLoaded({ bundleWriter: true })
    click(shape(1), ...at(1))
    await userEvent.keyboard('t')
    await userEvent.click(screen.getByRole('menuitem', { name: /Save selection as template/ }))
    const dialog = screen.getByRole('dialog', { name: 'Save as template' })
    await userEvent.type(within(dialog).getByLabelText('Name'), ' Standard pilot ')
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Everyone on HWS0023' }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('already exists')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(api.createFlagTemplate).toHaveBeenLastCalledWith('HWS0023', {
      scope: 'project', name: 'Standard pilot',
      patch: { shape: 'rectangle', dimensions: { L: 5, W: 5 }, classification: 'constructed_4', surveyed_thickness: '4in',
        surveyed_mark: 'number_only', surveyed_is_assessable: true, surveyed_non_assessable_reason: null, defect_codes: [] },
    })
  })

  it('takes exactly one flag to save one', async () => {
    flags = row()
    await renderLoaded()
    click(shape(1), ...at(1))
    ctrlPress(shape(2), ...at(2))
    await userEvent.keyboard('t')
    expect(screen.getByRole('menuitem', { name: /Save selection as template/ })).toBeDisabled()
  })

  it("renames one, replacing what it writes only when asked, and deletes one after asking", async () => {
    flags = row()
    api.listFlagTemplates.mockResolvedValue(SAVED)
    api.updateFlagTemplate.mockImplementation(async (id, values) => ({ ...SAVED[0], ...values }))
    api.deleteFlagTemplate.mockResolvedValue(undefined)
    await renderLoaded()
    click(shape(1), ...at(1))
    const edit = async () => {
      await userEvent.keyboard('t')
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit My usual' }))
      return screen.getByRole('dialog', { name: 'Edit template' })
    }
    let dialog = await edit()
    await userEvent.type(within(dialog).getByLabelText('Name'), ' 7')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.updateFlagTemplate).toHaveBeenCalledWith('t1', { name: 'My usual 7' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    dialog = await edit()
    await userEvent.click(within(dialog).getByRole('checkbox', { name: "Replace it with flag #1's" }))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.updateFlagTemplate).toHaveBeenLastCalledWith('t1',
      { name: 'My usual', patch: expect.objectContaining({ dimensions: { L: 5, W: 5 }, classification: 'constructed_4' }) }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.keyboard('t')
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete My usual' }))
    expect(api.deleteFlagTemplate).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(api.deleteFlagTemplate).toHaveBeenCalledWith('t1'))
  })

  it("a new PIR's first flag starts from the person's last one anywhere, unless they turned that off", async () => {
    flags = []
    api.updateFlag.mockImplementation(async (id, body) => ({ ...flag(id), ...body }))
    const first = await renderLoaded({ userId: 'u1' })
    await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
    click(overlay(), 300, 200)
    await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalledTimes(1))
    await userEvent.click(await screen.findByRole('radio', { name: 'Constructed 7"' }))
    await waitFor(() => expect(window.localStorage.getItem('u1:last_flag')).toContain('"classification":"constructed_7"'))
    first.unmount()

    const place = async () => {
      api.createFlagOnPage.mockClear()
      const view = await renderLoaded({ userId: 'u1' })
      await userEvent.click(screen.getByRole('button', { name: 'Rectangle' }))
      click(overlay(), 300, 200)
      await waitFor(() => expect(api.createFlagOnPage).toHaveBeenCalledTimes(1))
      await screen.findByRole('button', { name: /^Flag #/ })
      view.unmount()
      return api.createFlagOnPage.mock.calls[0][1]
    }
    expect((await place()).classification).toBe('constructed_7')
    window.localStorage.setItem('u1:seed_first_flag', 'off')
    expect((await place()).classification).toBe('constructed_4')
  })

  describe('Row and Area', () => {
    const drag = (from, to) => { press(overlay(), ...from); moveTo(...to); release(...to) }
    const dialog = (name) => screen.getByRole('dialog', { name })
    const bodies = () => api.createFlagsOnPage.mock.calls[0][1]

    beforeEach(() => { flags = [] })

    it('fills a dragged run with flags edge to edge, adds them in one call and selects them', async () => {
      await renderLoaded()
      await userEvent.click(screen.getByRole('button', { name: 'Row' }))
      press(overlay(), 100, 200)
      moveTo(500, 240)
      expect(screen.getByTestId('row-live')).toHaveTextContent('8 flags · 200.00 SF · across')
      expect(screen.getByTestId('laid-flags').querySelectorAll('polygon')).toHaveLength(8)
      release(500, 240)
      const box = dialog('Row of flags')
      expect(within(box).getByTestId('lay-summary')).toHaveTextContent('8 flags · 200.00 SF')
      await userEvent.click(within(box).getByRole('button', { name: 'Add 8 flags' }))
      await waitFor(() => expect(api.createFlagsOnPage).toHaveBeenCalledTimes(1))
      expect(api.createFlagsOnPage.mock.calls[0][0]).toBe('page-1')
      expect(bodies()).toHaveLength(8)
      expect(bodies()[0]).toMatchObject({ display_order: 1, sketch_x: 125, sketch_y: 225, dimensions: { L: 5, W: 5 }, classification: 'constructed_4' })
      expect(await screen.findByText('8 flags added: #1 to #8.')).toBeInTheDocument()
      expect(screen.getByTestId('selection-count')).toHaveTextContent('8 flags selected')
      expect(screen.getByRole('button', { name: 'Row' })).toHaveAttribute('aria-pressed', 'false')
    })

    it('takes another template with its size, a gap and a typed count', async () => {
      api.listFlagTemplates.mockResolvedValue([{ ...SAVED[0], name: 'Wide', patch: { shape: 'rectangle', dimensions: { L: 6, W: 4 }, classification: 'constructed_7' } }])
      await renderLoaded()
      await userEvent.click(screen.getByRole('button', { name: 'Row' }))
      drag([100, 200], [500, 240])
      const box = dialog('Row of flags')
      await userEvent.selectOptions(within(box).getByLabelText('Template'), await within(box).findByRole('option', { name: 'Wide (personal)' }))
      expect(within(box).getByLabelText('Length (ft)')).toHaveValue('6')
      await userEvent.clear(within(box).getByLabelText('Gap (ft)'))
      await userEvent.type(within(box).getByLabelText('Gap (ft)'), '1')
      expect(within(box).getByTestId('lay-summary')).toHaveTextContent('5 flags · 120.00 SF')
      await userEvent.type(within(box).getByLabelText('How many flags'), '3')
      await userEvent.click(within(box).getByRole('button', { name: 'Add 3 flags' }))
      await waitFor(() => expect(bodies()).toHaveLength(3))
      expect(bodies().map(body => body.sketch_x)).toEqual([130, 200, 270])
      expect(bodies()[0]).toMatchObject({ classification: 'constructed_7', dimensions: { L: 6, W: 4 } })
    })

    it('starts on a neighbour\'s edge, warns of an overlap and refuses a corner quadrant', async () => {
      flags = [flag('f1', { sketch_x: 75, sketch_y: 200 }), flag('f2', { display_order: 2, sketch_x: 320, sketch_y: 200 }),
        flag('f3', { display_order: 3, sketch_x: 700, sketch_y: 210, shape: 'corner_quadrant', dimensions: { H: 2, C: 8.49, R1: 6, R2: 6, A: 0, B: 0 } })]
      await renderLoaded()
      await userEvent.click(screen.getByRole('button', { name: 'Row' }))
      drag([103, 178], [400, 200]) // 0.3 ft off flag 1's top right corner
      expect(dialog('Row of flags')).toHaveTextContent('Overlaps flag #2.')
      await userEvent.click(within(dialog('Row of flags')).getByRole('button', { name: /Add 6/ }))
      await waitFor(() => expect(bodies()[0]).toMatchObject({ display_order: 4, sketch_x: 125, sketch_y: 200 }))

      await userEvent.click(screen.getByRole('button', { name: 'Row' }))
      drag([500, 180], [900, 220])
      expect(within(dialog('Row of flags')).getByRole('alert')).toHaveTextContent('Row overlaps corner quadrant #3: end the row before it.')
      expect(within(dialog('Row of flags')).getByRole('button', { name: /^Add/ })).toBeDisabled()
    })

    it('keeps the form with the refusal when nothing could be added', async () => {
      api.createFlagsOnPage.mockRejectedValue(new Error('Flag #2: boom'))
      await renderLoaded()
      await userEvent.click(screen.getByRole('button', { name: 'Row' }))
      drag([100, 200], [300, 240])
      await userEvent.click(within(dialog('Row of flags')).getByRole('button', { name: 'Add 4 flags' }))
      expect(await within(dialog('Row of flags')).findByRole('alert')).toHaveTextContent('Flag #2: boom. No flag was added.')
    })

    it('cuts a drawn area into flags of equal size, and asks again past ten', async () => {
      await renderLoaded()
      await userEvent.click(screen.getByRole('button', { name: 'Area' }))
      click(overlay(), 100, 100)
      click(overlay(), 400, 103) // nearly level: drawn level
      click(overlay(), 400, 150)
      click(overlay(), 101, 150)
      await userEvent.keyboard('{Enter}')
      const box = dialog('Flags in this area')
      expect(within(box).getByRole('alert')).toHaveTextContent('Type how many flags')
      await userEvent.type(within(box).getByLabelText('How many flags'), '6')
      expect(within(box).getByTestId('lay-summary')).toHaveTextContent('6 flags · 150.00 SF · 25.00 SF each')
      await userEvent.type(within(box).getByLabelText('How many flags'), '{Backspace}12')
      await userEvent.click(within(box).getByRole('button', { name: 'Add 12 flags' }))
      expect(box).toHaveTextContent('This will add 12 flags. Are you sure?')
      expect(api.createFlagsOnPage).not.toHaveBeenCalled()
      await userEvent.click(within(box).getByRole('button', { name: 'Yes, add 12' }))
      await waitFor(() => expect(bodies()).toHaveLength(12))
      expect(bodies()[0]).toMatchObject({ shape: 'rectangle', dimensions: { L: 2.5, W: 5 }, sketch_x: 112.5, sketch_y: 125 })
    })

    it('Esc leaves the drawing; closing the form goes back to it', async () => {
      await renderLoaded()
      await userEvent.click(screen.getByRole('button', { name: 'Area' }))
      click(overlay(), 100, 100)
      click(overlay(), 400, 100)
      await userEvent.keyboard('{Enter}')
      expect(await screen.findByText('An area takes three corners or more.')).toBeInTheDocument()
      click(overlay(), 400, 150)
      await userEvent.click(screen.getByRole('button', { name: 'Finish area' }))
      await userEvent.click(within(dialog('Flags in this area')).getByRole('button', { name: 'Cancel' }))
      expect(screen.getByTestId('area-drawing')).toBeInTheDocument()
      await userEvent.keyboard('{Escape}')
      expect(screen.queryByTestId('lay-bar')).not.toBeInTheDocument()
      expect(api.createFlagsOnPage).not.toHaveBeenCalled()
    })

    it('ends a quick drag where it was let go, before any move was drawn', async () => {
      await renderLoaded()
      await userEvent.click(screen.getByRole('button', { name: 'Row' }))
      press(overlay(), 100, 200)
      release(300, 240)
      expect(within(dialog('Row of flags')).getByTestId('lay-summary')).toHaveTextContent('4 flags')
    })

    it('needs a scale, and a writer', async () => {
      const { unmount } = await renderLoaded({ pages: [page(1), page(2, { scale_px_per_ft: null })] })
      await userEvent.click(screen.getByRole('button', { name: 'Area' }))
      press(screen.getAllByTestId('sketch-overlay')[1], 300, 200)
      expect(await screen.findByText(`Page 2: ${NO_SCALE_REASON}`)).toBeInTheDocument()
      unmount()
      await renderLoaded({ writer: false })
      expect(screen.queryByRole('button', { name: 'Row' })).not.toBeInTheDocument()
    })
  })

  it('a reader gets no template menu', async () => {
    flags = row()
    await renderLoaded({ writer: false })
    expect(screen.queryByRole('button', { name: /Apply template/ })).not.toBeInTheDocument()
  })
})

describe('SketchWorkspace — corner quadrant refinements', () => {
  const DIMS = { H: 1, C: 10, R1: 5, R2: 5, A: 0, B: 0 }
  const cq = (extra = {}) => flag('cq', { display_order: 1, shape: 'corner_quadrant', dimensions: DIMS, sketch_x: 300, sketch_y: 300,
    surveyed_is_assessable: false, surveyed_non_assessable_reason: 'corner_quadrant', ...extra })
  const at = (frame) => framePlacement(cq(), 10).toPage(frame)
  const handle = (key) => screen.getByRole('button', { name: `Drag ${key} of flag #1` })

  it('draws the boundary and the measurements (R1, R2, H and C), and the eye hides and shows them', async () => {
    flags = [cq()]
    await renderLoaded()
    const group = document.querySelector('[data-quadrant-id="cq"]')
    expect(within(group).getByTestId('cq-boundary')).toBeInTheDocument()
    const labels = [...group.querySelectorAll('[data-dimension]')].map(g => g.dataset.dimension)
    expect(labels).toEqual(['R1', 'R2', 'H', 'C'])
    expect(group).toHaveTextContent('R1 = 5 ft')
    expect(group).toHaveTextContent('C = 10 ft')
    // C has a label and no dimension line
    expect(group.querySelector('[data-dimension="C"] line')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Hide the measurements of flag #1' }))
    expect(within(group).queryByTestId('cq-measurements')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show the measurements of flag #1' }))
    expect(within(group).getByTestId('cq-measurements')).toBeInTheDocument()
  })

  it('draws A and B lines too when there is a notch (five lines, and C)', async () => {
    flags = [cq({ dimensions: { H: 2, C: 8, R1: 6, R2: 6, A: 1, B: 1.5 } })]
    await renderLoaded()
    const lines = [...document.querySelectorAll('[data-quadrant-id="cq"] [data-dimension]')].map(g => g.dataset.dimension)
    expect(lines).toEqual(['R1', 'R2', 'H', 'A', 'B', 'C'])
  })

  it('stripes the flags it claims, keeping their own marks, and not the others', async () => {
    const inside = at({ x: 1.2, y: 3.8 })
    flags = [cq(), flag('in', { display_order: 2, dimensions: { L: 2, W: 2 }, sketch_x: inside.x, sketch_y: inside.y,
      surveyed_mark: 'cross', surveyed_is_assessable: false, surveyed_non_assessable_reason: 'other' }),
    flag('out', { display_order: 3, sketch_x: 900, sketch_y: 600 })]
    await renderLoaded()
    expect(flagShape(2).querySelector('[data-testid="cq-claimed"]')).toBeInTheDocument()
    // Its cross is drawn over the stripes
    const children = [...flagShape(2).children]
    expect(children.indexOf(flagShape(2).querySelector('[data-testid="non-assessable-cross"]')))
      .toBeGreaterThan(children.indexOf(flagShape(2).querySelector('[data-testid="cq-claimed"]')))
    expect(flagShape(3).querySelector('[data-testid="cq-claimed"]')).toBeNull()
  })

  it('shows the handles on the selected quadrant only, to a writer', async () => {
    flags = [cq()]
    await renderLoaded()
    expect(screen.queryByRole('button', { name: 'Drag R1 of flag #1' })).not.toBeInTheDocument()
    click(flagShape(1), ...Object.values(at({ x: 1, y: 4 })))
    expect(handle('R1')).toBeInTheDocument()
    expect(handle('H')).toBeInTheDocument()
    expect(handle('A and B')).toBeInTheDocument()
  })

  it('dragging R1 PATCHes R1 and the centre, keeping C; Reset to auto puts the typed measurements back', async () => {
    flags = [cq()]
    await renderLoaded()
    click(flagShape(1), ...Object.values(at({ x: 1, y: 4 })))
    const target = at({ x: 7, y: 5 })
    press(handle('R1'), ...Object.values(at({ x: 5, y: 5 })))
    moveTo(target.x, target.y)
    release(target.x, target.y)
    await waitFor(() => expect(api.updateFlag).toHaveBeenCalled())
    const [id, body] = api.updateFlag.mock.calls[0]
    expect(id).toBe('cq')
    expect(body.dimensions).toEqual({ ...DIMS, R1: 7 })
    expect(body).toHaveProperty('sketch_x')
    expect(body).toHaveProperty('sketch_y')
    // The right angle stays where it was
    const corner = at({ x: 0, y: 5 })
    const after = framePlacement({ ...cq(), ...body }, 10).toPage({ x: 0, y: 5 })
    expect(after.x).toBeCloseTo(corner.x, 1)
    expect(after.y).toBeCloseTo(corner.y, 1)

    await userEvent.click(await screen.findByRole('button', { name: 'Reset to auto' }))
    await waitFor(() => expect(api.updateFlag).toHaveBeenCalledTimes(2))
    expect(api.updateFlag.mock.calls[1][1]).toEqual({ dimensions: DIMS, sketch_x: 300, sketch_y: 300 })
    expect(screen.queryByRole('button', { name: 'Reset to auto' })).not.toBeInTheDocument()
  })

  it("refuses a notch the formula can't take, without saving", async () => {
    flags = [cq()]
    await renderLoaded()
    click(flagShape(1), ...Object.values(at({ x: 1, y: 4 })))
    const target = at({ x: 5, y: 0 })
    press(handle('A and B'), ...Object.values(at({ x: 0, y: 5 })))
    moveTo(target.x, target.y)
    release(target.x, target.y)
    expect(await screen.findByText(/Flag #1 can't take that shape: Correction rectangle exceeds/)).toBeInTheDocument()
    expect(api.updateFlag).not.toHaveBeenCalled()
  })

  it('a reader sees the overlay but no handles', async () => {
    flags = [cq()]
    await renderLoaded({ writer: false })
    click(flagShape(1), ...Object.values(at({ x: 1, y: 4 })))
    expect(document.querySelector('[data-quadrant-id="cq"] [data-testid="cq-measurements"]')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Drag R1 of flag #1' })).not.toBeInTheDocument()
  })
})
