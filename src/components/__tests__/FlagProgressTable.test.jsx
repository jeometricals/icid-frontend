import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import FlagProgressTable from '../FlagProgressTable'
import { CONCRETE, SIDEWALK, progressItem } from '../../test/progress'

const cells = () => screen.getAllByRole('row').slice(1).map(tr => within(tr).getAllByRole('cell').map(td => td.textContent))

describe('FlagProgressTable', () => {
  it('has the three states, the live total and the percent as columns', () => {
    render(<FlagProgressTable payItems={[SIDEWALK]} label="Flags" />)
    expect(screen.getAllByRole('columnheader').map(th => th.textContent))
      .toEqual(['Pay Item', 'Description', 'Approved', 'In flight', 'Unclaimed', 'Live total', '%'])
  })

  it('prints the walkthrough: quantities to two decimals, no counts (pilot sweep #3), empty states as a dash', () => {
    render(<FlagProgressTable payItems={[SIDEWALK, CONCRETE]} label="Flags" />)
    expect(screen.getByRole('table', { name: 'Flags' })).toBeInTheDocument()
    expect(cells()).toEqual([
      ['4.13 AAS (SF)SE384-CONS', '4.13 AAS description', '383.44', '—', '—', '383.44', '100.0%'],
      ['73.21AC (CY)SE384-CONS', '73.21AC description', '3.01', '—', '—', '3.01', '100.0%'],
    ])
    expect(screen.queryByText(/flags?\)/)).not.toBeInTheDocument()
  })

  it('splits a pay item across its states', () => {
    const item = progressItem('4.13 AAS', 'SF', 11.29, {
      approved: { quantity: 100, value: 1129 },
      in_flight: { quantity: 50.5, value: 570.15 },
      unclaimed: { quantity: 1240, value: 13999.6 },
    })
    render(<FlagProgressTable payItems={[item]} label="Flags" />)
    expect(cells()[0].slice(2)).toEqual(['100.00', '50.50', '1,240.00', '1,390.50', '7.2%'])
  })

  it('gives a dash for the percent of a pay item with nothing live', () => {
    render(<FlagProgressTable payItems={[progressItem('9.01', 'EA', 50)]} label="Flags" />)
    expect(cells()[0].slice(2)).toEqual(['—', '—', '—', '—', '—'])
  })
})
