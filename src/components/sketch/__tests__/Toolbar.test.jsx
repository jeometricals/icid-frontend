import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SketchWorkspace, { NO_SCALE_REASON, SELECT_HINT } from '../SketchWorkspace'
import { SKETCH_SHORTCUTS } from '../../../data/sketchShortcuts'
import * as api from '../../../services/api'

vi.mock('../../../services/api', () => ({
  listFlags: vi.fn(), getContractItems: vi.fn(), createFlagOnPage: vi.fn(), updateFlag: vi.fn(), updateFlags: vi.fn(), deleteFlag: vi.fn(), confirmFlag: vi.fn(),
  setPirPageScale: vi.fn(), listPirFeatures: vi.fn(), listPirSegments: vi.fn(), listFlagNonAssessableAreas: vi.fn(),
  updateSegment: vi.fn(), getPageTitleBlock: vi.fn(), putSidewalkStrip: vi.fn(), createSegment: vi.fn(), deleteSegment: vi.fn(),
  getMeasurement: vi.fn(), bundleFlags: vi.fn(), updateMeasurement: vi.fn(), unbundleMeasurement: vi.fn(), listPirMatchLines: vi.fn(),
  createFeature: vi.fn(), updateFeature: vi.fn(), deleteFeature: vi.fn(), listFlagTemplates: vi.fn(),
}))

// The sketch toolbar's two rows (Slice Toolbar Reorganization). Whether a row fits can't be seen here (no layout): that is
// a browser check at 1280 px.
const PAGE = { pir_page_id: 'page-1', pir_id: 'pir-1', page_number: 1, image_url: 'https://s/p1.png', width_px: 1200, height_px: 800,
  scale_px_per_ft: 10, rotation_deg: 0 }
const flag = (number, x) => ({
  id: `f${number}`, pir_id: 'pir-1', pir_page_id: 'page-1', display_order: number, shape: 'rectangle', dimensions: { L: 5, W: 5 },
  sketch_x: x, sketch_y: 200, rotation: 0, surveyed_mark: 'number_only', surveyed_is_assessable: true, surveyed_non_assessable_reason: null,
  surveyed_thickness: '4in', classification: 'constructed_4', added_in_field: false, added_flag_confirmed: false, pay_item_id: null,
  computed_quantity: 25, reported_quantity: null, quantity: 25, quantity_delta_reason: null,
})

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  window.scrollBy = vi.fn()
  api.listFlags.mockResolvedValue([flag(1, 300), flag(2, 350)])
  api.getContractItems.mockResolvedValue([])
  api.listPirFeatures.mockResolvedValue([])
  api.listPirSegments.mockResolvedValue([])
  api.listPirMatchLines.mockResolvedValue([])
  api.listFlagTemplates.mockResolvedValue([])
  api.getPageTitleBlock.mockResolvedValue(null)
})

async function renderLoaded(props = {}) {
  render(<SketchWorkspace pir={{ id: 'pir-1', project_id: 'HWS0023' }} pages={[PAGE]} writer userId="u1" {...props} />)
  await screen.findByRole('heading', { name: 'All flags' })
}
const reviewer = { bundleWriter: true, stripWriter: true }
const button = (name) => screen.getByRole('button', { name })
const names = (element) => within(element).queryAllByRole('button').map(found => found.getAttribute('aria-label') ?? found.textContent)
const tools = () => screen.getByTestId('toolbar-tools')
const second = () => screen.getByTestId('toolbar-selection')
const press = (number, more = {}) => {
  const target = screen.getByRole('button', { name: `Flag #${number}` })
  fireEvent.pointerDown(target, { button: 0, pointerId: 1, ...more })
  fireEvent.pointerUp(target, { button: 0, pointerId: 1, ...more })
}
const key = (name, more) => fireEvent.keyDown(document.body, { key: name, ...more })
const zoomText = () => screen.getByTestId('zoom-level').textContent

describe('the first row', () => {
  const REST = ['DWU', 'Draw curb', 'Curb type and pay item']
  const DRAW = ['Rectangle', 'Shapes', 'Row', 'Area']

  it('has the drawing tools in order, Measure for whoever bundles, then the mode and "?"', async () => {
    await renderLoaded(reviewer)
    expect(names(tools())).toEqual([...DRAW, 'Add flag', 'Cover', ...REST, 'Measure', 'Field', 'Office', 'Keyboard shortcuts'])
  })

  it('puts Add flag and Cover first in field mode; an inspector has no Measure', async () => {
    await renderLoaded({ defaultMode: 'field' })
    expect(names(tools())).toEqual(['Add flag', 'Cover', ...DRAW, ...REST, 'Field', 'Office', 'Keyboard shortcuts'])
  })
})

describe('the Shapes menu', () => {
  const menu = () => screen.queryByRole('menu', { name: 'More shapes' })

  it('lists the other shapes; the arrows move, Enter picks, and the button keeps the shape picked', async () => {
    await renderLoaded()
    await userEvent.click(button('Shapes'))
    expect(within(menu()).getAllByRole('menuitemradio').map(item => item.textContent))
      .toEqual(['Trapezoid', 'Right triangle', 'Polygon', 'Arc', 'Corner quadrant'])
    expect(screen.getByRole('menuitemradio', { name: 'Trapezoid' })).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}')
    expect(screen.getByRole('menuitemradio', { name: 'Corner quadrant' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(menu()).not.toBeInTheDocument()
    expect(button('Right triangle')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(button('Rectangle'))
    expect(button('Right triangle')).toHaveAttribute('aria-pressed', 'false') // still named after it, not armed
    await userEvent.click(button('Right triangle'))
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Right triangle' }))
    expect(button('Right triangle')).toHaveAttribute('aria-pressed', 'true')
  })

  it('closes on Esc, back on its button and keeping the selection, and on a click outside', async () => {
    await renderLoaded()
    press(1)
    await userEvent.click(button('Shapes'))
    await userEvent.keyboard('{Escape}')
    expect(menu()).not.toBeInTheDocument()
    expect(button('Shapes')).toHaveFocus()
    expect(button('Flag #1')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(button('Shapes'))
    fireEvent.pointerDown(document.body)
    expect(menu()).not.toBeInTheDocument()
  })

  it("keeps the page's shortcuts waiting while it is open", async () => {
    await renderLoaded()
    await userEvent.click(button('Shapes'))
    await userEvent.keyboard('r')
    key('+')
    expect(button('Row')).toHaveAttribute('aria-pressed', 'false')
    expect(zoomText()).toBe('100%')
  })
})

describe('the second row', () => {
  it('is there with nothing selected, and holds the selection tools of the role', async () => {
    await renderLoaded(reviewer)
    expect(second()).toHaveTextContent(SELECT_HINT)
    expect(second()).toHaveClass('min-h-9')
    expect(names(second())).toEqual([])
    press(1)
    press(2, { ctrlKey: true })
    expect(second()).toHaveTextContent('2 flags selected')
    expect(names(second())).toEqual(['Apply template', 'Bundle flags (2)', 'Draw outline', 'Clear'])
    await userEvent.click(button('Clear'))
    expect(second()).toHaveTextContent(SELECT_HINT)
  })

  it('has only the template and Clear for an inspector', async () => {
    await renderLoaded()
    press(1)
    expect(names(second())).toEqual(['Apply template', 'Clear'])
  })

  it('says when no page has a scale', async () => {
    await renderLoaded({ pages: [{ ...PAGE, scale_px_per_ft: null }] })
    expect(second()).toHaveTextContent(NO_SCALE_REASON)
  })

  it('is not there for a reader', async () => {
    await renderLoaded({ writer: false })
    expect(screen.queryByTestId('toolbar-selection')).not.toBeInTheDocument()
  })

  it('holds the line of the tool in use, inside the sticky toolbar', async () => {
    await renderLoaded(reviewer)
    const holds = (id) => expect(second()).toContainElement(screen.getByTestId(id))
    expect(screen.getByTestId('sketch-toolbar')).toContainElement(second())
    await userEvent.click(button('Draw curb'))
    holds('curb-drawing')
    expect(names(second())).toEqual(['Finish', 'Cancel'])
    await userEvent.click(button('Cancel'))
    await userEvent.click(button('Area'))
    holds('lay-bar')
    await userEvent.click(button('Cancel'))
    await userEvent.click(button('Measure'))
    holds('measure-bar')
    await userEvent.click(button('Done'))
    press(1)
    press(2, { ctrlKey: true })
    await userEvent.click(button('Draw outline'))
    holds('outline-bar')
  })
})

describe('the zoom, over the page', () => {
  it('is out of the toolbar; + and − step, 0 goes back to 100%, and typing them in a field does nothing', async () => {
    await renderLoaded()
    expect(screen.getByTestId('sketch-toolbar')).not.toContainElement(screen.getByRole('group', { name: 'Zoom' }))
    key('+')
    key('=')
    expect(zoomText()).toBe('150%')
    key('-')
    expect(zoomText()).toBe('125%')
    key('0')
    expect(zoomText()).toBe('100%')
    press(1)
    fireEvent.keyDown(screen.getByLabelText('Length (ft)'), { key: '-' })
    expect(zoomText()).toBe('100%')
  })
})

describe('the shortcuts', () => {
  const panel = () => screen.queryByTestId('shortcuts-panel')

  it('"?" opens the list of every shortcut and closes it, as do its button and Esc', async () => {
    await renderLoaded()
    key('?', { shiftKey: true })
    for (const { title, rows } of SKETCH_SHORTCUTS) {
      expect(within(panel()).getByRole('heading', { name: title })).toBeInTheDocument()
      for (const [keys, does] of rows) expect(within(panel()).getByText(does).previousSibling).toHaveTextContent(keys)
    }
    key('?', { shiftKey: true })
    expect(panel()).not.toBeInTheDocument()
    await userEvent.click(button('Keyboard shortcuts'))
    expect(panel()).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(panel()).not.toBeInTheDocument()
    await userEvent.click(button('Keyboard shortcuts'))
    await userEvent.click(button('Keyboard shortcuts'))
    expect(panel()).not.toBeInTheDocument()
  })

  it.each([['r', 'Row'], ['a', 'Area'], ['c', 'Draw curb']])('%s starts %s, once: a second press changes nothing', async (letter, name) => {
    await renderLoaded()
    key(letter)
    expect(button(name)).toHaveAttribute('aria-pressed', 'true')
    key(letter)
    expect(button(name)).toHaveAttribute('aria-pressed', 'true')
    key('Escape')
    await waitFor(() => expect(button(name)).toHaveAttribute('aria-pressed', 'false'))
  })

  it('leaves R, A and C alone with Ctrl held or in a field', async () => {
    await renderLoaded()
    key('c', { ctrlKey: true })
    press(1)
    fireEvent.keyDown(screen.getByLabelText('Length (ft)'), { key: 'r' })
    expect(button('Draw curb')).toHaveAttribute('aria-pressed', 'false')
    expect(button('Row')).toHaveAttribute('aria-pressed', 'false')
  })
})
