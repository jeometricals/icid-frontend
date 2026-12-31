import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import UserMenu from '../UserMenu'
import { seedsFirstFlag } from '../../lib/lastFlag'
import * as AuthContext from '../../contexts/AuthContext'
import { ProjectRolesContext } from '../../contexts/ProjectRolesContext'
import { TaskCountContext } from '../../contexts/TaskCountContext'
import { DEMO_USER, TEST_USER, UNSIGNED_USER } from '../../test/users'

// The real modal needs a canvas and the signature service; here it is a stand-in that can succeed or be cancelled
vi.mock('../SignatureSetupModal', () => ({
  default: ({ isOpen, onClose, onSuccess, title }) => (isOpen ? (
    <div role="dialog" aria-label={title ?? 'Set Up Your Signature'}>
      <button onClick={() => { onSuccess?.(); onClose() }}>finish signature</button>
      <button onClick={onClose}>cancel signature</button>
    </div>
  ) : null),
}))

// The real modal calls the backend; here it is a stand-in that can succeed or be cancelled
vi.mock('../ChangePasswordModal', () => ({
  default: ({ onClose, onSuccess }) => (
    <div role="dialog" aria-label="Change Password">
      <button onClick={() => { onSuccess?.(); onClose() }}>finish password</button>
      <button onClick={onClose}>cancel password</button>
    </div>
  ),
}))

let logout

function CurrentUrl() {
  return <div data-testid="url">{useLocation().pathname}</div>
}

// rolesByProject: the roles the user holds on each project; taskCount: the IDRs waiting on them. None unless a test says so.
function renderMenu(user, rolesByProject = {}, taskCount = 0) {
  vi.spyOn(AuthContext, 'useAuth').mockReturnValue({ user, logout })
  return render(
    <MemoryRouter initialEntries={['/projects']}>
      <ProjectRolesContext.Provider value={{ rolesByProject, error: null, reload: () => {} }}>
        <TaskCountContext.Provider value={{ total: taskCount, refresh: async () => {} }}>
          <div>
            <UserMenu />
            <button>elsewhere on the page</button>
          </div>
        </TaskCountContext.Provider>
      </ProjectRolesContext.Provider>
      <CurrentUrl />
    </MemoryRouter>
  )
}

const trigger = () => screen.getByRole('button', { name: /^User menu:/ })
const menu = () => screen.queryByRole('menu')
const item = name => screen.getByRole('menuitem', { name })
const itemNames = () => screen.getAllByRole('menuitem').map(el => el.textContent)
const confirmDialog = () => screen.queryByRole('dialog', { name: 'Sign out of demo mode?' })
const signatureDialog = name => screen.queryByRole('dialog', { name })
const open = () => userEvent.click(trigger())

beforeEach(() => {
  vi.restoreAllMocks()
  logout = vi.fn().mockResolvedValue(undefined)
})

const SEED_ON = 'New PIR starts from my last flag: On'

describe('UserMenu — the trigger', () => {
  it('shows the user\'s first name and starts closed', () => {
    renderMenu(TEST_USER)
    expect(trigger()).toHaveTextContent('Genghis')
    expect(trigger()).not.toHaveTextContent('Khan')
    expect(trigger()).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    expect(menu()).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign Out' })).not.toBeInTheDocument() // it lives in the menu now
  })

  it('falls back to the email when the user has no first name', () => {
    renderMenu({ ...TEST_USER, first_name: null })
    expect(trigger()).toHaveTextContent('KhanG@magnoleng.pc')
  })

  it('shows the Demo Mode badge only for a demo user', () => {
    const { unmount } = renderMenu(TEST_USER)
    expect(screen.queryByText('Demo Mode')).not.toBeInTheDocument()
    unmount()
    renderMenu(DEMO_USER)
    expect(trigger()).toHaveTextContent('Demo')
    expect(screen.getByText('Demo Mode')).toBeInTheDocument()
  })

  it('renders nothing when nobody is signed in', () => {
    const { container } = renderMenu(null)
    expect(container.querySelector('[aria-haspopup]')).toBeNull()
  })
})

describe('UserMenu — opening and closing', () => {
  it('opens on a click, under the name, with focus on the first item', async () => {
    renderMenu(TEST_USER)
    await open()
    expect(menu()).toBeInTheDocument()
    expect(trigger()).toHaveAttribute('aria-expanded', 'true')
    expect(menu().className).toContain('right-0')
    expect(item('Update signature')).toHaveFocus()
  })

  it('closes on a second click of the name', async () => {
    renderMenu(TEST_USER)
    await open()
    await open()
    expect(menu()).not.toBeInTheDocument()
  })

  it('closes on a click elsewhere', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'elsewhere on the page' }))
    expect(menu()).not.toBeInTheDocument()
    expect(logout).not.toHaveBeenCalled()
  })

  it('closes on Escape and gives focus back to the name', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.keyboard('{Escape}')
    expect(menu()).not.toBeInTheDocument()
    expect(trigger()).toHaveFocus()
  })

  it('closes when an item is picked', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.click(item('Update signature'))
    expect(menu()).not.toBeInTheDocument()
  })

  it('closes when focus tabs away', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.tab()
    expect(menu()).not.toBeInTheDocument()
  })
})

describe('UserMenu — keyboard', () => {
  it('opens with the down arrow on the name', async () => {
    renderMenu(TEST_USER)
    trigger().focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(item('Update signature')).toHaveFocus()
  })

  it('moves between items with the arrow keys, wrapping at the ends, and Home and End', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.keyboard('{ArrowDown}')
    expect(item('Change password')).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(item(SEED_ON)).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(item('Sign Out')).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(item('Update signature')).toHaveFocus() // wrapped
    await userEvent.keyboard('{ArrowUp}')
    expect(item('Sign Out')).toHaveFocus() // wrapped the other way
    await userEvent.keyboard('{Home}')
    expect(item('Update signature')).toHaveFocus()
    await userEvent.keyboard('{End}')
    expect(item('Sign Out')).toHaveFocus()
  })

  it('activates the focused item with Enter', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.keyboard('{End}{Enter}')
    expect(logout).toHaveBeenCalledTimes(1)
    expect(menu()).not.toBeInTheDocument()
  })
})

describe('UserMenu — signature item', () => {
  it('reads "Set up signature" for a user without one, and opens the setup dialog', async () => {
    renderMenu(UNSIGNED_USER)
    await open()
    expect(itemNames()).toEqual(['Set up signature', 'Change password', SEED_ON, 'Sign Out'])
    expect(item('Set up signature')).not.toHaveAttribute('title')
    await userEvent.click(item('Set up signature'))
    expect(signatureDialog('Set Up Your Signature')).toBeInTheDocument()
  })

  it('reads "Update signature" for a user with one, with a tooltip saying when it was set', async () => {
    renderMenu(TEST_USER)
    await open()
    expect(itemNames()).toEqual(['Update signature', 'Change password', SEED_ON, 'Sign Out'])
    expect(item('Update signature')).toHaveAttribute('title', 'Set on Oct 1, 2026')
    await userEvent.click(item('Update signature'))
    expect(signatureDialog('Update Your Signature')).toBeInTheDocument()
  })

  it('closes the dialog when it is finished or cancelled, without signing out', async () => {
    renderMenu(UNSIGNED_USER)
    await open()
    await userEvent.click(item('Set up signature'))
    await userEvent.click(screen.getByRole('button', { name: 'cancel signature' }))
    expect(signatureDialog('Set Up Your Signature')).not.toBeInTheDocument()
    await open()
    await userEvent.click(item('Set up signature'))
    await userEvent.click(screen.getByRole('button', { name: 'finish signature' }))
    expect(signatureDialog('Set Up Your Signature')).not.toBeInTheDocument()
    expect(logout).not.toHaveBeenCalled()
  })

  it('is hidden for a demo user, who keeps Sign Out', async () => {
    renderMenu(DEMO_USER)
    await open()
    expect(itemNames()).toEqual(['Sign Out'])
    expect(screen.queryByRole('menuitem', { name: /signature/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('separator')).not.toBeInTheDocument() // nothing above Sign Out to divide it from
  })

  it('is divided from Sign Out for everyone else', async () => {
    renderMenu(TEST_USER)
    await open()
    expect(screen.getAllByRole('separator')).toHaveLength(1)
  })
})

describe('UserMenu — Change password', () => {
  const passwordDialog = () => screen.queryByRole('dialog', { name: 'Change Password' })
  const banner = () => screen.queryByRole('status')

  it('sits between the signature item and Sign Out for a regular user', async () => {
    renderMenu(TEST_USER, { HWS0023: ['oe'] })
    await open()
    expect(itemNames()).toEqual(['My Tasks', 'Update signature', 'Change password', SEED_ON, 'Sign Out'])
  })

  it('is hidden for a demo user', async () => {
    renderMenu(DEMO_USER)
    await open()
    expect(screen.queryByRole('menuitem', { name: 'Change password' })).not.toBeInTheDocument()
  })

  it('opens the dialog and closes the menu', async () => {
    renderMenu(TEST_USER)
    expect(passwordDialog()).not.toBeInTheDocument()
    await open()
    await userEvent.click(item('Change password'))
    expect(passwordDialog()).toBeInTheDocument()
    expect(menu()).not.toBeInTheDocument()
  })

  it('announces a change once, until dismissed, without signing out', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.click(item('Change password'))
    await userEvent.click(screen.getByRole('button', { name: 'finish password' }))
    expect(passwordDialog()).not.toBeInTheDocument()
    expect(banner()).toHaveTextContent('Password updated. Use it on next sign-in.')
    expect(logout).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(banner()).not.toBeInTheDocument()
  })

  it('announces nothing when the dialog is cancelled, and drops the banner when it is opened again', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.click(item('Change password'))
    await userEvent.click(screen.getByRole('button', { name: 'cancel password' }))
    expect(passwordDialog()).not.toBeInTheDocument()
    expect(banner()).not.toBeInTheDocument()

    await open()
    await userEvent.click(item('Change password'))
    await userEvent.click(screen.getByRole('button', { name: 'finish password' }))
    expect(banner()).toBeInTheDocument()
    await open()
    await userEvent.click(item('Change password'))
    expect(banner()).not.toBeInTheDocument()
  })
})

describe('UserMenu — Sign Out', () => {
  it('signs a regular user out straight away, with no confirmation', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.click(item('Sign Out'))
    expect(logout).toHaveBeenCalledTimes(1)
    expect(confirmDialog()).not.toBeInTheDocument()
  })

  it('asks a demo user to confirm, warning that their test data will be deleted', async () => {
    renderMenu(DEMO_USER)
    await open()
    await userEvent.click(item('Sign Out'))
    const dialog = confirmDialog()
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByText('This will delete all your test data. Continue?')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(logout).not.toHaveBeenCalled()
  })

  it('does nothing when the demo user cancels', async () => {
    renderMenu(DEMO_USER)
    await open()
    await userEvent.click(item('Sign Out'))
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Cancel' }))
    expect(confirmDialog()).not.toBeInTheDocument()
    expect(logout).not.toHaveBeenCalled()
  })

  it('signs the demo user out on confirmation, showing Working... meanwhile', async () => {
    let finish
    logout.mockReturnValue(new Promise(resolve => { finish = resolve }))
    renderMenu(DEMO_USER)
    await open()
    await userEvent.click(item('Sign Out'))
    await userEvent.click(within(confirmDialog()).getByRole('button', { name: 'Sign out' }))
    expect(logout).toHaveBeenCalledTimes(1)
    expect(within(confirmDialog()).getByRole('button', { name: 'Working...' })).toBeDisabled()
    expect(within(confirmDialog()).getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(trigger()).toBeDisabled()
    await act(async () => finish())
  })
})

describe('UserMenu — My Tasks', () => {
  it('is hidden for a user who only inspects', async () => {
    renderMenu(TEST_USER, { HWS0023: ['inspector'], SE384: ['inspector'] })
    await open()
    expect(itemNames()).toEqual(['Update signature', 'Change password', SEED_ON, 'Sign Out'])
  })

  it.each([
    ['an OE on one project', TEST_USER, { HWS0023: ['inspector'], SE384: ['oe'] }],
    ['an RE on one project', TEST_USER, { HWS0023: ['inspector', 're'] }],
  ])('is the first item for %s', async (_, user, roles) => {
    renderMenu(user, roles)
    await open()
    expect(itemNames()).toEqual(['My Tasks', 'Update signature', 'Change password', SEED_ON, 'Sign Out'])
  })

  it('is the first item for an admin with no project roles', async () => {
    renderMenu({ ...TEST_USER, role: 'admin' }, {})
    await open()
    expect(itemNames()[0]).toBe('My Tasks')
  })

  it('stays hidden while the roles are still loading', async () => {
    renderMenu(TEST_USER, null)
    await open()
    expect(itemNames()).not.toContain('My Tasks')
  })

  it('is hidden for a demo user', async () => {
    renderMenu(DEMO_USER, { DEMO01: ['inspector'] })
    await open()
    expect(itemNames()).toEqual(['Sign Out'])
  })

  it('opens the review queue and closes the menu', async () => {
    renderMenu(TEST_USER, { HWS0023: ['oe'] })
    await open()
    await userEvent.click(item('My Tasks'))
    expect(screen.getByTestId('url')).toHaveTextContent('/review')
    expect(menu()).not.toBeInTheDocument()
  })
})

describe('UserMenu — All IDRs (Admin)', () => {
  const ADMIN = { ...TEST_USER, role: 'admin' }

  it('sits after the signature and password items for an admin', async () => {
    renderMenu(ADMIN)
    await open()
    expect(itemNames()).toEqual(['My Tasks', 'Update signature', 'Change password', SEED_ON, 'All IDRs (Admin)',
      'All Users (Admin)', 'All Projects (Admin)', 'Import Smart PIRs (Admin)', 'Sign Out'])
  })

  it('opens the Smart PIR import for an admin', async () => {
    renderMenu(ADMIN)
    await open()
    await userEvent.click(item('Import Smart PIRs (Admin)'))
    expect(screen.getByTestId('url')).toHaveTextContent('/admin/import-smart-pirs')
  })

  it.each([
    ['an inspector', TEST_USER, { HWS0023: ['inspector'] }],
    ['an RE', TEST_USER, { HWS0023: ['re'] }],
    ['a demo user', DEMO_USER, { DEMO01: ['inspector'] }],
  ])('is hidden for %s', async (_, user, roles) => {
    renderMenu(user, roles)
    await open()
    expect(itemNames()).not.toContain('All IDRs (Admin)')
    expect(itemNames()).not.toContain('Import Smart PIRs (Admin)')
  })

  it('opens the admin list and closes the menu', async () => {
    renderMenu(ADMIN)
    await open()
    await userEvent.click(item('All IDRs (Admin)'))
    expect(screen.getByTestId('url')).toHaveTextContent('/admin/idrs')
    expect(menu()).not.toBeInTheDocument()
  })
})

describe('UserMenu — All Users (Admin)', () => {
  const ADMIN = { ...TEST_USER, role: 'admin' }

  it.each([
    ['an inspector', TEST_USER, { HWS0023: ['inspector'] }],
    ['an RE', TEST_USER, { HWS0023: ['re'] }],
    ['a demo user', DEMO_USER, { DEMO01: ['inspector'] }],
  ])('is hidden for %s', async (_, user, roles) => {
    renderMenu(user, roles)
    await open()
    expect(itemNames()).not.toContain('All Users (Admin)')
  })

  it('opens the users page and closes the menu', async () => {
    renderMenu(ADMIN)
    await open()
    await userEvent.click(item('All Users (Admin)'))
    expect(screen.getByTestId('url')).toHaveTextContent('/admin/users')
    expect(menu()).not.toBeInTheDocument()
  })
})

describe('UserMenu — All Projects (Admin)', () => {
  const ADMIN = { ...TEST_USER, role: 'admin' }

  it.each([
    ['an inspector', TEST_USER, { HWS0023: ['inspector'] }],
    ['an RE', TEST_USER, { HWS0023: ['re'] }],
    ['a demo user', DEMO_USER, { DEMO01: ['inspector'] }],
  ])('is hidden for %s', async (_, user, roles) => {
    renderMenu(user, roles)
    await open()
    expect(itemNames()).not.toContain('All Projects (Admin)')
  })

  it('opens the projects page and closes the menu', async () => {
    renderMenu(ADMIN)
    await open()
    await userEvent.click(item('All Projects (Admin)'))
    expect(screen.getByTestId('url')).toHaveTextContent('/admin/projects')
    expect(menu()).not.toBeInTheDocument()
  })
})

describe('UserMenu — task badges', () => {
  const REVIEWER_ROLES = { HWS0023: ['oe'] }
  const dot = () => screen.queryByTestId('task-dot')
  const tasksItem = () => screen.getByRole('menuitem', { name: /^My Tasks/ })

  it('shows neither badge when nothing is waiting', async () => {
    renderMenu(TEST_USER, REVIEWER_ROLES, 0)
    expect(dot()).not.toBeInTheDocument()
    await open()
    expect(tasksItem()).toHaveTextContent(/^My Tasks$/)
  })

  it('puts a red dot, with no number, on the name while tasks are waiting', () => {
    renderMenu(TEST_USER, REVIEWER_ROLES, 3)
    expect(trigger()).toContainElement(dot())
    expect(dot()).toHaveClass('bg-red-500')
    expect(dot()).toHaveTextContent('You have tasks waiting') // for screen readers only
    expect(trigger()).not.toHaveTextContent('3')
  })

  it.each([[1, '1'], [42, '42'], [99, '99'], [100, '99+'], [731, '99+']])(
    'shows %i waiting as "%s" beside My Tasks', async (count, text) => {
      renderMenu(TEST_USER, REVIEWER_ROLES, count)
      await open()
      const badge = within(tasksItem()).getByLabelText(`${count} waiting`)
      expect(badge).toHaveTextContent(text)
      expect(badge).toHaveClass('bg-construction-600')
    })

  it('shows no dot to someone without the My Tasks item, whatever the count says', () => {
    renderMenu(TEST_USER, { HWS0023: ['inspector'] }, 5)
    expect(dot()).not.toBeInTheDocument()
  })

  it('still opens My Tasks with a badge on it', async () => {
    renderMenu(TEST_USER, REVIEWER_ROLES, 2)
    await open()
    await userEvent.click(tasksItem())
    expect(screen.getByTestId('url')).toHaveTextContent('/review')
  })
})

describe('UserMenu — starting a new PIR from the last flag (Slice Bulk Measurement B)', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => window.localStorage.clear())

  it('turns it off and on again for this user, and stays open', async () => {
    renderMenu(TEST_USER)
    await open()
    await userEvent.click(item(SEED_ON))
    expect(item('New PIR starts from my last flag: Off')).toBeInTheDocument()
    expect(seedsFirstFlag(TEST_USER.uuid)).toBe(false)
    expect(seedsFirstFlag('someone-else')).toBe(true)
    await userEvent.click(item('New PIR starts from my last flag: Off'))
    expect(item(SEED_ON)).toBeInTheDocument()
    expect(seedsFirstFlag(TEST_USER.uuid)).toBe(true)
  })
})
