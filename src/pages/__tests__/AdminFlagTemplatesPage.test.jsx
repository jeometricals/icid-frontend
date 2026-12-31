import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AdminFlagTemplatesPage from '../AdminFlagTemplatesPage'
import * as api from '../../services/api'
import * as AuthContext from '../../contexts/AuthContext'
import { TEST_USER } from '../../test/users'

vi.mock('../../services/api', () => ({ listFlagTemplates: vi.fn(), updateFlagTemplate: vi.fn(), deleteFlagTemplate: vi.fn() }))

const shared = (id, name) => ({
  template_id: id, scope: 'project', project_id: 'HWS0023', name, patch: { classification: 'constructed_7' }, can_edit: true,
  created_by_name: 'Olive Eng', created_at: '2026-10-01T12:00:00Z', updated_at: '2026-10-02T12:00:00Z',
})

const renderPage = (user = { ...TEST_USER, role: 'admin' }) => {
  vi.spyOn(AuthContext, 'useAuth').mockReturnValue({ user })
  return render(
    <MemoryRouter initialEntries={['/admin/projects/HWS0023/templates']}>
      <Routes>
        <Route path="/admin/projects/:projectId/templates" element={<AdminFlagTemplatesPage />} />
        <Route path="/admin/projects" element={<p>All projects</p>} />
      </Routes>
    </MemoryRouter>,
  )
}
const names = () => screen.getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell')[0].textContent)

describe('AdminFlagTemplatesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.listFlagTemplates.mockResolvedValue([{ ...shared('t0', 'My own'), scope: 'user' }, shared('t1', 'Apron'), shared('t2', 'Curb side')])
  })

  it("lists the project's shared templates, never a personal one", async () => {
    renderPage()
    await screen.findByRole('table')
    expect(api.listFlagTemplates).toHaveBeenCalledWith('HWS0023')
    expect(names()).toEqual(['Apron', 'Curb side'])
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Constructed 7"')
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Olive Eng')
  })

  it('renames one, keeping the list by name, and shows a refusal in the dialog', async () => {
    api.updateFlagTemplate.mockRejectedValueOnce(new Error('Name taken')).mockResolvedValueOnce(shared('t1', 'Zone A'))
    renderPage()
    await userEvent.click((await screen.findAllByRole('button', { name: 'Rename' }))[0])
    const dialog = screen.getByRole('dialog', { name: 'Edit template' })
    expect(within(dialog).queryByRole('checkbox')).not.toBeInTheDocument()
    await userEvent.clear(within(dialog).getByLabelText('Name'))
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Zone A')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Name taken')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(names()).toEqual(['Curb side', 'Zone A']))
    expect(api.updateFlagTemplate).toHaveBeenLastCalledWith('t1', { name: 'Zone A' })
  })

  it('deletes one after asking', async () => {
    api.deleteFlagTemplate.mockResolvedValue(undefined)
    renderPage()
    await userEvent.click((await screen.findAllByRole('button', { name: 'Delete' }))[1])
    expect(api.deleteFlagTemplate).not.toHaveBeenCalled()
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(names()).toEqual(['Apron']))
    expect(api.deleteFlagTemplate).toHaveBeenCalledWith('t2')
  })

  it('says when there are none, and offers a retry when they cannot be read', async () => {
    api.listFlagTemplates.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([])
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('No shared templates on this project yet.')).toBeInTheDocument()
  })

  it('is for admins only', () => {
    renderPage(TEST_USER)
    expect(screen.getByText('Only an admin can manage flag templates.')).toBeInTheDocument()
    expect(api.listFlagTemplates).not.toHaveBeenCalled()
  })
})
