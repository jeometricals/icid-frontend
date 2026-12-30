import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FlagPanel, { CORNER_QUADRANT_EXISTING, parseDimensions } from '../FlagPanel'
import * as api from '../../../services/api'
import { MOCK_CONTRACT_ITEMS } from '../../../test/contractItems'

vi.mock('../../../services/api', () => ({ updateFlag: vi.fn() }))

const FLAG = {
  id: 'flag-1', pir_page_id: 'page-1', display_order: 3, shape: 'rectangle', dimensions: { L: 5, W: 5 },
  sketch_x: 100, sketch_y: 100, rotation: 0, surveyed_mark: 'number_only', surveyed_is_assessable: true,
  surveyed_non_assessable_reason: null, surveyed_thickness: '4in', added_in_field: false, pay_item_id: null,
  computed_quantity: 25, reported_quantity: null, quantity: 25, quantity_delta_reason: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  api.updateFlag.mockImplementation(async (id, body) => ({ ...FLAG, ...body, computed_quantity: body.dimensions ? body.dimensions.L * body.dimensions.W : 25 }))
})

function renderPanel(props = {}) {
  const onSaved = vi.fn()
  const onDelete = vi.fn()
  const view = render(
    <FlagPanel flag={FLAG} contractItems={MOCK_CONTRACT_ITEMS} writer onSaved={onSaved} onDelete={onDelete} {...props} />,
  )
  return { onSaved, onDelete, ...view }
}

const sent = () => api.updateFlag.mock.calls.map(([, body]) => body)

describe('FlagPanel — editing', () => {
  it('saves a dimension edit after a pause, in one PATCH, and hands over the answer (with the backend\'s area)', async () => {
    const { onSaved } = renderPanel()
    expect(screen.getByText('25.00 SF')).toBeInTheDocument()
    const length = screen.getByLabelText('Length (ft)')
    await userEvent.clear(length)
    await userEvent.type(length, '8')
    expect(api.updateFlag).not.toHaveBeenCalled()
    await waitFor(() => expect(api.updateFlag).toHaveBeenCalledTimes(1))
    expect(api.updateFlag).toHaveBeenCalledWith('flag-1', { shape: 'rectangle', dimensions: { L: 8, W: 5 } })
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ computed_quantity: 40 })))
  })

  it("doesn't send dimensions out of range, and says so", async () => {
    renderPanel()
    await userEvent.clear(screen.getByLabelText('Width (ft)'))
    expect(screen.getByText('Every length above 0.')).toBeInTheDocument()
    await new Promise(resolve => setTimeout(resolve, 400))
    expect(api.updateFlag).not.toHaveBeenCalled()
  })

  it('starts a new shape from its default dimensions, sent with it', async () => {
    renderPanel()
    await userEvent.selectOptions(screen.getByLabelText('Shape'), 'triangle')
    expect(screen.getByLabelText('Leg a (ft)')).toHaveValue(5)
    await waitFor(() => expect(sent()).toEqual([{ shape: 'triangle', dimensions: { a: 5, b: 5 } }]))
  })

  it('takes an arc\'s angle in degrees and sends radians', async () => {
    renderPanel({ flag: { ...FLAG, shape: 'arc', dimensions: { r: 5, theta: Math.PI } } })
    expect(screen.getByLabelText('Angle (°)')).toHaveValue(180)
    await userEvent.clear(screen.getByLabelText('Angle (°)'))
    await userEvent.type(screen.getByLabelText('Angle (°)'), '90')
    await waitFor(() => expect(sent().at(-1).dimensions.theta).toBeCloseTo(Math.PI / 2))
  })

  it('edits a polygon\'s vertices, never fewer than three', async () => {
    renderPanel({ flag: { ...FLAG, shape: 'polygon', dimensions: { vertices: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 0, y: 3 }] } } })
    expect(screen.getByRole('button', { name: 'Remove vertex 1' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Add vertex' }))
    await userEvent.type(screen.getByLabelText('Vertex 4 x (ft)'), '-1')
    await userEvent.type(screen.getByLabelText('Vertex 4 y (ft)'), '2')
    await waitFor(() => expect(sent().at(-1).dimensions.vertices).toHaveLength(4))
  })

  it('saves the rotation, the mark and the display order', async () => {
    renderPanel()
    await userEvent.clear(screen.getByLabelText('Rotation (°)'))
    await userEvent.type(screen.getByLabelText('Rotation (°)'), '45')
    await userEvent.click(screen.getByRole('radio', { name: 'Tick' }))
    await userEvent.clear(screen.getByLabelText('Display order'))
    await userEvent.type(screen.getByLabelText('Display order'), '9')
    await waitFor(() => expect(api.updateFlag).toHaveBeenCalled())
    expect(Object.assign({}, ...sent())).toEqual({ rotation: 45, surveyed_mark: 'tick', display_order: 9 })
  })

  it('takes the mark away for a flag added in the field, and gives "Number only" back when unticked', async () => {
    renderPanel()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Added in field' }))
    expect(screen.getByRole('radio', { name: 'Tick' })).toBeDisabled()
    await waitFor(() => expect(sent().at(-1)).toEqual({ added_in_field: true, surveyed_mark: 'none' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Added in field' }))
    await waitFor(() => expect(sent().at(-1)).toEqual({ added_in_field: false, surveyed_mark: 'number_only' }))
  })

  it('waits for a reason before saving a flag as non-assessable', async () => {
    renderPanel()
    await userEvent.click(screen.getByRole('radio', { name: 'Non-assessable' }))
    expect(screen.getByText('Pick a reason to save it as non-assessable.')).toBeInTheDocument()
    await new Promise(resolve => setTimeout(resolve, 400))
    expect(api.updateFlag).not.toHaveBeenCalled()
    await userEvent.selectOptions(screen.getByLabelText('Non-assessable reason'), 'hydrant')
    await waitFor(() => expect(sent()).toEqual([
      { surveyed_is_assessable: false, surveyed_non_assessable_reason: 'hydrant' }]))
  })

  it('offers "Outside property line" as a reason (Slice Y1.5)', async () => {
    renderPanel()
    await userEvent.click(screen.getByRole('radio', { name: 'Non-assessable' }))
    await userEvent.selectOptions(screen.getByLabelText('Non-assessable reason'), 'Outside property line')
    await waitFor(() => expect(sent()).toEqual([
      { surveyed_is_assessable: false, surveyed_non_assessable_reason: 'outside_property_line' }]))
  })

  it('picks a pay item from the contract items', async () => {
    renderPanel()
    await userEvent.click(screen.getByRole('button', { name: 'Choose' }))
    const list = screen.getByRole('listbox', { name: 'Pay items' })
    await userEvent.click(within(list).getAllByRole('button')[1])
    await waitFor(() => expect(sent()).toEqual([{ pay_item_id: MOCK_CONTRACT_ITEMS[1].contract_item_id }]))
  })

  it('overrides the reported quantity, and clears the override', async () => {
    renderPanel({ flag: { ...FLAG, reported_quantity: 30, quantity_delta_reason: 'Field measure' } })
    expect(screen.getByLabelText('Reported quantity (SF)')).toHaveValue(30)
    await userEvent.clear(screen.getByLabelText('Reported quantity (SF)'))
    await userEvent.type(screen.getByLabelText('Reported quantity (SF)'), '32.5')
    await waitFor(() => expect(sent().at(-1)).toEqual({ reported_quantity: 32.5 }))
    await userEvent.click(screen.getByRole('button', { name: 'Clear override' }))
    expect(screen.getByLabelText('Reported quantity (SF)')).toHaveValue(null)
    expect(screen.getByLabelText('Quantity delta reason')).toHaveValue('')
    await waitFor(() => expect(sent().at(-1)).toEqual({ reported_quantity: null }))
  })

  it('saves the quantity delta reason, a blank one as null', async () => {
    renderPanel()
    await userEvent.type(screen.getByLabelText('Quantity delta reason'), 'Field measure')
    await waitFor(() => expect(sent().at(-1)).toEqual({ quantity_delta_reason: 'Field measure' }))
  })

  it('shows a refusal at the top', async () => {
    api.updateFlag.mockRejectedValue(Object.assign(new Error('Pay item belongs to a different project'), { status: 400 }))
    renderPanel()
    await userEvent.click(screen.getByRole('radio', { name: 'Tick' }))
    expect(await screen.findByText("Couldn't save the flag: Pay item belongs to a different project")).toBeInTheDocument()
  })

  it('sends what is still waiting when it closes (another flag is selected)', async () => {
    const { unmount } = renderPanel()
    await userEvent.click(screen.getByRole('radio', { name: 'Tick' }))
    unmount()
    expect(api.updateFlag).toHaveBeenCalledWith('flag-1', { surveyed_mark: 'tick' })
  })

  it('hands Delete flag to the page', async () => {
    const { onDelete } = renderPanel()
    await userEvent.click(screen.getByRole('button', { name: 'Delete flag' }))
    expect(onDelete).toHaveBeenCalledWith(FLAG)
  })
})

describe('FlagPanel — reading', () => {
  it('shows a reader everything disabled, with no Delete', () => {
    renderPanel({ writer: false })
    expect(screen.getByLabelText('Length (ft)')).toBeDisabled()
    expect(screen.getByRole('radio', { name: 'Tick' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Choose' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Delete flag' })).not.toBeInTheDocument()
  })
})

describe('parseDimensions', () => {
  it('takes every shape\'s typed dimensions, or null', () => {
    expect(parseDimensions('trapezoid', { a: '4', b: '6', w: '5' })).toEqual({ a: 4, b: 6, w: 5 })
    expect(parseDimensions('rectangle', { L: '4', W: '' })).toBeNull()
    expect(parseDimensions('arc', { r: '5', theta: '400' })).toBeNull()
    expect(parseDimensions('polygon', { vertices: [{ x: '0', y: '0' }, { x: '1', y: '1' }, { x: '2', y: '2' }] })).toBeNull()
  })
})

describe('FlagPanel — a flag an approved IDR claimed', () => {
  it('says which IDR claimed it and when it was constructed, the IDR a button that opens it', async () => {
    const onOpenIdr = vi.fn()
    const claimed = { ...FLAG, claimed_by_idr_id: 'idr-9', claimed_by_idr_number: '042', constructed_on: '2026-10-03', is_constructed: true }
    renderPanel({ flag: claimed, onOpenIdr })
    expect(screen.getByText(/Claimed by/)).toHaveTextContent('Claimed by IDR 042 · constructed Oct 3')
    await userEvent.click(screen.getByRole('button', { name: 'IDR 042' }))
    expect(onOpenIdr).toHaveBeenCalledWith(claimed)
  })

  it('says nothing of a claim on an unclaimed flag', () => {
    renderPanel()
    expect(screen.queryByText(/Claimed by/)).not.toBeInTheDocument()
  })
})

describe('FlagPanel — classification (Simplified Smart PIR)', () => {
  const picker = () => within(screen.getByRole('radiogroup', { name: 'Classification' })).getAllByRole('radio')

  it("offers the four classifications, the flag's own picked", () => {
    renderPanel()
    expect(picker().map(radio => radio.value)).toEqual(['constructed_4', 'constructed_7', 'existing', 'tree'])
    expect(screen.getByRole('radio', { name: 'Constructed 4"' })).toBeChecked()
  })

  it('sends the classification alone, and shows the pay item the backend swapped with it', async () => {
    const [before, after] = MOCK_CONTRACT_ITEMS
    api.updateFlag.mockResolvedValue({ ...FLAG, classification: 'constructed_7', surveyed_thickness: '7in', pay_item_id: after.contract_item_id })
    renderPanel({ flag: { ...FLAG, pay_item_id: before.contract_item_id } })
    expect(screen.getByText(new RegExp(before.description.slice(0, 12)))).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Constructed 7"' }))
    await waitFor(() => expect(sent()).toEqual([{ classification: 'constructed_7' }]))
    expect(await screen.findByText(new RegExp(after.description.slice(0, 12)))).toBeInTheDocument()
  })

  it('takes the pay item and the override away from an existing flag and a tree', async () => {
    renderPanel()
    await userEvent.click(screen.getByRole('radio', { name: 'Tree' }))
    expect(screen.queryByText('Pay item')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Assessability' })).not.toBeInTheDocument()
    expect(screen.getByText(/never billed or assessed/)).toBeInTheDocument()
  })

  it('goes back to what the flag was when the backend refuses', async () => {
    api.updateFlag.mockRejectedValue(Object.assign(new Error('Break up its bundle first'), { status: 422 }))
    renderPanel()
    await userEvent.click(screen.getByRole('radio', { name: 'Tree' }))
    expect(await screen.findByText("Couldn't save the flag: Break up its bundle first")).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Constructed 4"' })).toBeChecked()
  })

  it("can't change for a claimed flag, or by a reader", () => {
    const { unmount } = renderPanel({ flag: { ...FLAG, claimed_by_idr_id: 'idr-1', claimed_by_idr_number: '001' } })
    picker().forEach(radio => expect(radio).toBeDisabled())
    unmount()
    renderPanel({ writer: false })
    picker().forEach(radio => expect(radio).toBeDisabled())
  })

  it("doesn't offer an existing flag the corner-quadrant shape", () => {
    renderPanel({ flag: { ...FLAG, is_existing: true, surveyed_is_assessable: false } })
    expect(within(screen.getByLabelText('Shape')).getByRole('option', { name: CORNER_QUADRANT_EXISTING })).toBeDisabled()
  })

  it('keeps "7 inch assessed as 4 inch" in the survey record of a 7 inch flag', async () => {
    renderPanel({ flag: { ...FLAG, classification: 'constructed_7', surveyed_thickness: '7in' } })
    await userEvent.click(screen.getByRole('checkbox', { name: '7" assessed as 4"' }))
    await waitFor(() => expect(sent()).toEqual([{ surveyed_thickness: '7in_as_4in' }]))
  })

  it('field mode leaves out assessability, the override, the survey and the reported quantity', () => {
    renderPanel({ office: false, canOverride: true, flag: { ...FLAG, reported_quantity: 30 } })
    expect(screen.queryByRole('region', { name: 'Assessability' })).not.toBeInTheDocument()
    expect(screen.queryByText('Survey record')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Reported quantity (SF)')).not.toBeInTheDocument()
    expect(screen.getByText('Reported quantity: 30.00 SF')).toBeInTheDocument()
  })
})

describe('FlagPanel — the override (Simplified Smart PIR)', () => {
  it('asks an OE for a reason, then overrides', async () => {
    const { onSaved } = renderPanel({ canOverride: true })
    await userEvent.click(screen.getByRole('button', { name: 'Override: make it not assessable' }))
    expect(screen.getByRole('button', { name: 'Save override' })).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: /Why is it not assessable/ }), ' City tree root ')
    await userEvent.click(screen.getByRole('button', { name: 'Save override' }))
    expect(sent()).toEqual([{ is_assessable_override: false, is_assessable_override_reason: 'City tree root' }])
    expect(onSaved).toHaveBeenCalled()
  })

  it('says who overrode it and why, clears it, and locks the survey meanwhile', async () => {
    renderPanel({ canOverride: true, flag: { ...FLAG, surveyed_is_assessable: false, surveyed_non_assessable_reason: 'other',
      is_assessable_override: false, is_assessable_override_reason: 'Root', is_assessable_override_by_name: 'Olivia E' } })
    expect(screen.getByText('Overridden by Olivia E: Root')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Assessable' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Clear override' }))
    expect(sent()).toEqual([{ is_assessable_override: null }])
  })

  it('previews the part inside the strip, or says it is not computed; an inspector sees no override', () => {
    const { unmount } = renderPanel({ stripShare: 0.824 })
    expect(screen.getByTestId('strip-share')).toHaveTextContent('82% of it lies inside the sidewalk strip (a preview: it changes no bill)')
    expect(screen.queryByRole('button', { name: /Override/ })).not.toBeInTheDocument()
    unmount()
    renderPanel()
    expect(screen.getByTestId('strip-share')).toHaveTextContent('not computed')
  })
})

describe('FlagPanel — a flag added in the field', () => {
  it("says it doesn't bill yet, with Confirm for an OE only", async () => {
    const added = { ...FLAG, added_in_field: true, surveyed_mark: 'none', added_flag_confirmed: false }
    const onConfirm = vi.fn()
    const { unmount } = renderPanel({ flag: added, onConfirm })
    expect(screen.getByText(/doesn't bill until an OE or an RE confirms it/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument()
    unmount()
    renderPanel({ flag: added, onConfirm, canOverride: true })
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onConfirm).toHaveBeenCalledWith(added)
  })
})

describe('FlagPanel — a corner quadrant (Slice Y5)', () => {
  const QUADRANT = { ...FLAG, shape: 'corner_quadrant', dimensions: { H: 5.66, C: 18, R1: 12.58, R2: 12, A: 4.83, B: 3.83 },
    computed_quantity: 129.87, quantity: 129.87 }

  it('measures one on its card, sending the six together on Save', async () => {
    renderPanel({ flag: QUADRANT })
    expect(screen.getByTestId('corner-quadrant-card')).toBeInTheDocument()
    expect(screen.getByText('129.87 SF')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('A (length)'))
    await userEvent.type(screen.getByLabelText('A (length)'), '0')
    await new Promise(resolve => setTimeout(resolve, 400))
    expect(api.updateFlag).not.toHaveBeenCalled() // typing alone sends nothing
    await userEvent.click(screen.getByRole('button', { name: 'Save measurement' }))
    expect(sent()).toEqual([{ shape: 'corner_quadrant', dimensions: { H: 5.66, C: 18, R1: 12.58, R2: 12, A: 0, B: 3.83 } }])
  })

  it('becomes one from its default dimensions', async () => {
    renderPanel()
    await userEvent.selectOptions(screen.getByLabelText('Shape'), 'corner_quadrant')
    expect(screen.getByLabelText('H (height)')).toHaveValue('2')
    await waitFor(() => expect(sent()).toEqual([{ shape: 'corner_quadrant', dimensions: { H: 2, C: 8.49, R1: 6, R2: 6, A: 0, B: 0 } }]))
  })

  it('has no classification or thickness of its own: non-assessable, its pay item picked for it (pilot sweep #3)', () => {
    const item = MOCK_CONTRACT_ITEMS[0]
    renderPanel({ flag: { ...QUADRANT, surveyed_is_assessable: false, surveyed_non_assessable_reason: 'corner_quadrant',
      pay_item_id: item.contract_item_id } })
    expect(screen.getByTestId('corner-quadrant-classification')).toHaveTextContent(`Non-assessable (auto ${item.item_no})`)
    expect(screen.getByTestId('corner-quadrant-automatic')).toHaveTextContent('Non-assessable (automatic)')
    expect(screen.queryByRole('radio', { name: 'Assessable' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Classification' })).not.toBeInTheDocument()
  })

  it('says automatic while it has no pay item', () => {
    renderPanel({ flag: QUADRANT })
    expect(screen.getByTestId('corner-quadrant-classification')).toHaveTextContent('Non-assessable (automatic)')
  })

  it('gives the classification back when it becomes another shape', async () => {
    renderPanel({ flag: { ...QUADRANT, surveyed_is_assessable: false, surveyed_non_assessable_reason: 'corner_quadrant' } })
    await userEvent.selectOptions(screen.getByLabelText('Shape'), 'rectangle')
    expect(screen.getByRole('radio', { name: 'Constructed 4"' })).toBeChecked()
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Assessable' })).toBeChecked())
  })

  it("isn't offered to a bundled flag", () => {
    renderPanel({ flag: { ...FLAG, bundled: true, measurement_id: 'm1' } })
    const option = within(screen.getByLabelText('Shape')).getByRole('option', { name: 'Corner quadrant (not for a bundled flag)' })
    expect(option).toBeDisabled()
  })

  it('parses its six only when the whole works out', () => {
    const typed = { H: '5.66', C: '18', R1: '12.58', R2: '12', A: '4.83', B: '3.83' }
    expect(parseDimensions('corner_quadrant', typed)).toEqual({ H: 5.66, C: 18, R1: 12.58, R2: 12, A: 4.83, B: 3.83 })
    expect(parseDimensions('corner_quadrant', { ...typed, H: '10' })).toBeNull()
  })
})
