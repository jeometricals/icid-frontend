import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FlagsFallbackList, { EMPTY_TEXT } from '../FlagsFallbackList'
import { MOCK_CONTRACT_ITEMS } from '../../../test/contractItems'

const PAGES = [{ pir_page_id: 'page-1', page_number: 1 }, { pir_page_id: 'page-2', page_number: 2 }]
const flag = (id, extra = {}) => ({
  id, pir_page_id: 'page-1', display_order: 1, shape: 'rectangle', surveyed_thickness: '4in', pay_item_id: null,
  computed_quantity: 25, reported_quantity: null, surveyed_is_assessable: true, ...extra,
})
const FLAGS = [
  flag('b', { pir_page_id: 'page-2', display_order: 1, shape: 'arc', surveyed_thickness: '7in', reported_quantity: 1042.5 }),
  flag('a', { display_order: 2, pay_item_id: 'ci-1' }),
  flag('c', { display_order: 1, pay_item_id: 'gone' }),
]

function renderList(props = {}) {
  const onPick = vi.fn()
  render(<FlagsFallbackList flags={FLAGS} pages={PAGES} contractItems={MOCK_CONTRACT_ITEMS} onPick={onPick} {...props} />)
  return { onPick }
}

const bodyRows = () => within(screen.getByRole('region', { name: 'All flags' })).getAllByRole('row').slice(1)

describe('FlagsFallbackList', () => {
  it('lists every flag by page then display order, with the columns of the brief', () => {
    renderList()
    const headings = screen.getAllByRole('columnheader').map(cell => cell.textContent)
    expect(headings).toEqual(['Page', '#', 'Classification', 'Bundle', 'Shape', 'Pay item', 'Area (computed)', 'Quantity',
      'Assessable?', 'Added?'])
    expect(bodyRows().map(row => within(row).getAllByRole('cell').map(cell => cell.textContent))).toEqual([
      ['1', '1', 'Constructed 4"', '—', 'Rectangle', 'Not in the catalog', '25.00 SF', '25.00 SF', 'Yes', '—'],
      ['1', '2', 'Constructed 4"', '—', 'Rectangle', `${MOCK_CONTRACT_ITEMS[0].item_no} — ${MOCK_CONTRACT_ITEMS[0].description}`,
        '25.00 SF', '25.00 SF', 'Yes', '—'],
      ['2', '1', 'Constructed 7"', '—', 'Arc', '—', '25.00 SF', '1,042.50 SFreported', 'Yes', '—'],
    ])
  })

  it('hands a clicked row, or one Entered, to onPick with its page number', async () => {
    const { onPick } = renderList()
    await userEvent.click(bodyRows()[2])
    expect(onPick).toHaveBeenCalledWith(FLAGS[0], 2)
    bodyRows()[1].focus()
    await userEvent.keyboard('{Enter}')
    expect(onPick).toHaveBeenLastCalledWith(FLAGS[1], 1)
  })

  it('marks the selected flag and offers no edits', () => {
    renderList({ selectedId: 'a' })
    expect(bodyRows()[1]).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('says so when there are no flags', () => {
    renderList({ flags: [] })
    expect(screen.getByText(EMPTY_TEXT)).toBeInTheDocument()
  })
})

describe('FlagsFallbackList — Simplified Smart PIR', () => {
  const cellOf = (row, index) => within(row).getAllByRole('cell')[index]

  it('says where a quantity comes from, and gives none for an existing flag or a tree', () => {
    renderList({ numbers: { m1: 4 }, flags: [
      flag('o', { display_order: 1, bundled: true, measurement_id: 'm1', quantity: 30, reported_quantity: 30 }),
      flag('s', { display_order: 2, bundled: true, measurement_id: 'm1', quantity: 12.34 }),
      flag('n', { display_order: 3, bundled: false, quantity: 24 }),
      flag('e', { display_order: 4, quantity: 25, is_existing: true }),
      flag('t', { display_order: 5, quantity: 25, classification: 'tree' }),
    ] })
    expect(bodyRows().map(row => cellOf(row, 7).textContent)).toEqual(['30.00 SFreported', '12.34 SFbundle share', '24.00 SF', '—', '—'])
    expect(bodyRows().map(row => cellOf(row, 3).textContent)).toEqual(['M4', 'M4', '—', '—', '—'])
  })

  it('marks an added flag to confirm, and an overridden one', () => {
    renderList({ flags: [
      flag('a', { display_order: 1, added_in_field: true, added_flag_confirmed: false }),
      flag('b', { display_order: 2, added_in_field: true, added_flag_confirmed: true, surveyed_is_assessable: false, is_assessable_override: false }),
    ] })
    expect(bodyRows().map(row => cellOf(row, 9).textContent)).toEqual(['to confirm', 'Yes'])
    expect(cellOf(bodyRows()[1], 8)).toHaveTextContent(/^No\s*overridden$/)
  })

  it('leaves assessability out in field mode', () => {
    renderList({ office: false })
    expect(screen.queryByRole('columnheader', { name: 'Assessable?' })).not.toBeInTheDocument()
  })
})
