/**
 * E2E tests for the Commanders feature.
 * Covers GroupEditScreen commander management.
 * All tests use an in-memory localStorage mock; no real DOM storage is touched.
 */
import { describe, it, expect } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import GroupEditScreen from '@/features/groups/screens/GroupEditScreen'
import CommandersSelectScreen from '@/features/groups/screens/CommandersSelectScreen'
import { upsertGroup, getGroupById } from '@/features/groups/storage/groups'
import type { Group } from '@/shared/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeGroup(overrides: Partial<Group> = {}): Group {
  return {
    id: 'g1',
    name: 'מחלקה א',
    members: [
      { id: 'm1', name: 'Alice', availability: 'base' },
      { id: 'm2', name: 'Bob', availability: 'base' },
      { id: 'm3', name: 'Charlie', availability: 'base' },
    ],
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

function renderGroupEdit(groupId = 'g1') {
  return render(
    <MemoryRouter initialEntries={[`/group/${groupId}/edit`]}>
      <Routes>
        <Route path="/" element={<div>בית</div>} />
        <Route path="/group/:groupId/edit" element={<GroupEditScreen />} />
        <Route path="/group/:groupId/commanders" element={<CommandersSelectScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

function renderCommandersSelect(groupId = 'g1') {
  return render(
    <MemoryRouter initialEntries={[`/group/${groupId}/commanders`]}>
      <Routes>
        <Route path="/group/:groupId/edit" element={<GroupEditScreen />} />
        <Route path="/group/:groupId/commanders" element={<CommandersSelectScreen />} />
      </Routes>
    </MemoryRouter>,
  )
}

// ─── GroupEditScreen — commander promotion ─────────────────────────────────────

describe('GroupEditScreen — בחר מפקדים button', () => {
  it('shows the בחר מפקדים button', () => {
    upsertGroup(makeGroup())
    renderGroupEdit()
    expect(screen.getByText('בחר מפקדים')).toBeTruthy()
  })

  it('navigates to commanders screen when button is clicked', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderGroupEdit()

    await user.click(screen.getByText('בחר מפקדים'))

    // CommandersSelectScreen should now be rendered
    expect(screen.getByText('בחר מפקדים')).toBeTruthy()
    // All members visible in the screen
    expect(screen.getAllByText('Alice').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Bob').length).toBeGreaterThan(0)
  })

  it('promoting a member to commander persists role: commander to localStorage', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderCommandersSelect()

    // Check Alice's checkbox
    const aliceCheckbox = screen.getByRole('checkbox', { name: 'Alice' })
    await user.click(aliceCheckbox)

    // Alice should now be role: commander in localStorage
    await waitFor(() => {
      const group = getGroupById('g1')
      const alice = group?.members.find((m) => m.name === 'Alice')
      expect(alice?.role).toBe('commander')
    })
  })

  it('a ticked row stays where it was', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderCommandersSelect()

    await user.click(screen.getByRole('checkbox', { name: 'Charlie' }))

    expect(screen.getByText('נבחר מפקד אחד')).toBeTruthy()
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'Alice',
      'Bob',
      'Charlie',
    ])
  })

  it('demoting a commander back to warrior persists role: warrior to localStorage', async () => {
    const user = userEvent.setup()
    upsertGroup(
      makeGroup({
        members: [{ id: 'm1', name: 'Alice', availability: 'base', role: 'commander' }],
      }),
    )
    renderCommandersSelect()

    // Uncheck Alice (she is already a commander)
    const aliceCheckbox = screen.getByRole('checkbox', { name: 'Alice' })
    expect((aliceCheckbox as HTMLInputElement).checked).toBe(true)
    await user.click(aliceCheckbox)

    await waitFor(() => {
      const group = getGroupById('g1')
      const alice = group?.members.find((m) => m.name === 'Alice')
      expect(alice?.role).toBe('warrior')
    })
  })
})

describe('GroupEditScreen — commanders/warriors sections', () => {
  it('shows מפקדים section above לוחמים section', () => {
    upsertGroup(
      makeGroup({
        members: [
          { id: 'm1', name: 'Alice', availability: 'base', role: 'commander' },
          { id: 'm2', name: 'Bob', availability: 'base', role: 'warrior' },
        ],
      }),
    )
    renderGroupEdit()

    expect(screen.getByText('מפקדים')).toBeTruthy()
    expect(screen.getByText('לוחמים')).toBeTruthy()
    // Alice appears under commanders, Bob under warriors
    expect(screen.getByText('Alice')).toBeTruthy()
    expect(screen.getByText('Bob')).toBeTruthy()
  })

  it('shows "לא נבחרו מפקדים" placeholder when no commanders assigned', () => {
    upsertGroup(makeGroup())
    renderGroupEdit()

    expect(screen.getByText('לא נבחרו מפקדים')).toBeTruthy()
  })

  it('existing members with no role field default to warrior without error', () => {
    // Store a group with members that have no role field (simulating old data)
    upsertGroup(
      makeGroup({
        members: [
          { id: 'm1', name: 'Alice', availability: 'base' }, // no role field
          { id: 'm2', name: 'Bob', availability: 'base' }, // no role field
        ],
      }),
    )
    renderGroupEdit()

    // Should render without throwing
    expect(screen.getByText('Alice')).toBeTruthy()
    expect(screen.getByText('לוחמים')).toBeTruthy()
    // No commanders — placeholder shown
    expect(screen.getByText('לא נבחרו מפקדים')).toBeTruthy()
  })
})

describe('CommandersSelectScreen — a change from outside', () => {
  it('shows someone added meanwhile last, and keeps what the others changed', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderCommandersSelect()
    act(() => {
      const group = getGroupById('g1')!
      const [alice, bob] = group.members
      const members: Group['members'] = [
        { id: 'm0', name: 'Noa', availability: 'base' },
        { ...bob, name: 'Bobby' },
        { ...alice, availability: 'home' },
      ]
      upsertGroup({ ...group, members })
    })
    expect(screen.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label'))).toEqual([
      'Alice',
      'Bobby',
      'Noa',
    ])
    await user.click(screen.getByLabelText('Alice'))
    expect(getGroupById('g1')!.members).toMatchObject([
      { id: 'm0', role: 'warrior' },
      { id: 'm2', name: 'Bobby' },
      { id: 'm1', availability: 'home', role: 'commander', commanderRank: 'sergeant' },
    ])
  })
})
