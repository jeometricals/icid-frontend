import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DwuPanel from '../DwuPanel'
import FeatureGlyph from '../FeatureGlyph'
import ShapeToolbar from '../ShapeToolbar'
import * as api from '../../../services/api'

vi.mock('../../../services/api', () => ({ updateFeature: vi.fn(), deleteFeature: vi.fn() }))

const SF_ITEMS = [
  { contract_item_id: 'ci-de', item_no: '4.13 DE', budget_code: 'HW-200(P)', description: 'Embedded Preformed Detectable Warning Units', pay_unit: 'SF' },
  { contract_item_id: 'ci-aas', item_no: '4.13 AAS', budget_code: 'HW-200(S)', description: 'Sidewalk', pay_unit: 'S.F.' },
]
const dwu = (extra = {}) => ({
  feature_id: 'dwu-1', pir_page_id: 'page-1', feature_type: 'detectable_warning', area_impact: 'marker_only',
  sketch_x: 400, sketch_y: 300, rotation: 0, shape: 'rectangle', dimensions: { L: 2, W: 4 }, label: null,
  pay_item_id: 'ci-de', computed_quantity: 8, reported_quantity: null, quantity: 8, claimed_by_idr_id: null,
  constructed_on: null, ...extra,
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('DwuPanel (pilot sweep #3 D\')', () => {
  it('shows its size, pay item and area, and saves a resize and a turn', async () => {
    api.updateFeature.mockImplementation(async (id, body) => ({ ...dwu(), ...body, computed_quantity: 10 }))
    const onSaved = vi.fn()
    render(<DwuPanel feature={dwu()} sfItems={SF_ITEMS} writer onSaved={onSaved} onDeleted={vi.fn()} />)
    expect(screen.getByLabelText('Width (ft)')).toHaveValue(2)
    expect(screen.getByLabelText('Depth (ft)')).toHaveValue(4)
    expect(screen.getByLabelText('Pay item')).toHaveValue('ci-de')
    expect(screen.getByTestId('dwu-area')).toHaveTextContent('Area: 8.00 SF')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled() // nothing changed yet
    const width = screen.getByLabelText('Width (ft)')
    await userEvent.clear(width)
    await userEvent.type(width, '2.5')
    const rotation = screen.getByLabelText('Rotation (degrees)')
    await userEvent.clear(rotation)
    await userEvent.type(rotation, '90')
    expect(screen.getByTestId('dwu-area')).toHaveTextContent('Area: 10.00 SF')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(api.updateFeature).toHaveBeenCalledWith('dwu-1', { shape: 'rectangle', dimensions: { L: 2.5, W: 4 }, rotation: 90 })
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
  })

  it('refuses a width past 2 decimal places, as the server does', async () => {
    render(<DwuPanel feature={dwu()} sfItems={SF_ITEMS} writer onSaved={vi.fn()} onDeleted={vi.fn()} />)
    const depth = screen.getByLabelText('Depth (ft)')
    await userEvent.clear(depth)
    await userEvent.type(depth, '4.125')
    expect(screen.getByText('Width and depth are above 0, to 2 decimal places.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('changes its pay item to another SF item, or none', async () => {
    api.updateFeature.mockResolvedValue(dwu({ pay_item_id: null }))
    render(<DwuPanel feature={dwu()} sfItems={SF_ITEMS} writer onSaved={vi.fn()} onDeleted={vi.fn()} />)
    await userEvent.selectOptions(screen.getByLabelText('Pay item'), '')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(api.updateFeature).toHaveBeenCalledWith('dwu-1', { pay_item_id: null })
  })

  it('deletes it after asking', async () => {
    api.deleteFeature.mockResolvedValue(undefined)
    const onDeleted = vi.fn()
    render(<DwuPanel feature={dwu()} sfItems={SF_ITEMS} writer onSaved={vi.fn()} onDeleted={onDeleted} />)
    await userEvent.click(screen.getByRole('button', { name: /Delete DWU/ }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete DWU' }))
    expect(api.deleteFeature).toHaveBeenCalledWith('dwu-1')
    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
  })

  it('is read-only to a reader, and says when an approved IDR billed it', () => {
    render(<DwuPanel feature={dwu({ claimed_by_idr_id: 'idr-1', constructed_on: '2026-12-09' })} sfItems={SF_ITEMS}
      writer={false} onSaved={vi.fn()} onDeleted={vi.fn()} />)
    expect(screen.getByLabelText('Width (ft)')).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Delete DWU/ })).not.toBeInTheDocument()
    expect(screen.getByText(/Billed by an approved IDR \(constructed 2026-12-09\)/)).toBeInTheDocument()
  })
})

describe('the DWU tool', () => {
  it("arms the template from the toolbar and disarms it on a second click", async () => {
    const onPick = vi.fn()
    const { rerender } = render(<ShapeToolbar activeShape={null} onPick={onPick} dwu />)
    await userEvent.click(screen.getByRole('button', { name: 'DWU' }))
    expect(onPick).toHaveBeenCalledWith('dwu')
    rerender(<ShapeToolbar activeShape="dwu" onPick={onPick} dwu />)
    expect(screen.getByRole('button', { name: 'DWU' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'DWU' }))
    expect(onPick).toHaveBeenLastCalledWith(null)
  })

  it('is not offered without dwu', () => {
    render(<ShapeToolbar activeShape={null} onPick={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'DWU' })).not.toBeInTheDocument()
  })

  it('draws a DWU in purple, labelled with its size', () => {
    render(<svg><FeatureGlyph feature={dwu()} scale={10} size={14} /></svg>)
    const glyph = screen.getByTestId('feature')
    expect(glyph.querySelector('polygon')).toHaveAttribute('stroke', '#7c3aed')
    expect(glyph).toHaveTextContent("DWU 2'×4'")
  })
})
