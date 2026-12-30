/**
 * E2E tests for Group Management — HomeScreen + GroupEditScreen.
 * All tests use an in-memory localStorage mock; no real DOM storage is touched.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import HomeScreen from '@/app/HomeScreen'
import GroupEditScreen from '@/features/groups/screens/GroupEditScreen'
import {
  upsertGroup,
  updateMember,
  getGroups,
  getGroupById,
} from '@/features/groups/storage/groups'
import type { Group, MemberDetails } from '@/shared/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function renderApp(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/group/:groupId/edit" element={<GroupEditScreen />} />
        <Route path="/statistics" element={<div>סטטיסטיקות</div>} />
        <Route path="/schedule/new/step1" element={<div>שלב 1</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

function makeGroup(overrides: Partial<Group> = {}): Group {
  return {
    id: 'g1',
    name: 'מחלקה א',
    members: [
      { id: 'm1', name: 'Alice', availability: 'base' },
      { id: 'm2', name: 'Bob', availability: 'base' },
    ],
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

type User = ReturnType<typeof userEvent.setup>

const openMember = (user: User, name: string) => user.click(screen.getByRole('button', { name }))

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

afterEach(() => {
  vi.unstubAllGlobals()
})

// ─── HomeScreen — empty state ─────────────────────────────────────────────────

describe('HomeScreen — empty state', () => {
  it('shows welcome state when no groups exist', () => {
    renderApp()
    expect(screen.getByText('ברוך הבא! כדי להתחיל, צור קבוצת לוחמים שמורה')).toBeTruthy()
    expect(screen.getByText('צור קבוצה')).toBeTruthy()
  })

  it('shows empty schedules message when no schedules exist (requires a group)', () => {
    upsertGroup(makeGroup())
    renderApp()
    expect(screen.getByText('אין לוחות שמירה עדיין.')).toBeTruthy()
  })

  it('renders saved group cards when groups are present', () => {
    upsertGroup(makeGroup())
    renderApp()
    expect(screen.getByText('מחלקה א')).toBeTruthy()
  })
})

// ─── Group creation ───────────────────────────────────────────────────────────

describe('Group creation via modal', () => {
  it('creates an empty group and navigates to edit screen', async () => {
    const user = userEvent.setup()
    renderApp()

    // Welcome state — click the CTA to open creation modal
    await user.click(screen.getByText('צור קבוצה'))

    // Fill group name
    await user.type(screen.getByPlaceholderText("למשל: מחלקה א'"), 'פלוגה א')

    await user.click(screen.getByText('צור'))

    const groups = getGroups()
    expect(groups).toHaveLength(1)
    expect(groups[0].name).toBe('פלוגה א')
    expect(groups[0].members).toHaveLength(0)
  })

  it('shows error when group name is empty', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(screen.getByText('צור קבוצה'))
    await user.click(screen.getByText('צור'))

    expect(screen.getByText('שם הקבוצה נדרש')).toBeTruthy()
    expect(getGroups()).toHaveLength(0)
  })
})

// ─── GroupEditScreen ──────────────────────────────────────────────────────────

describe('GroupEditScreen — member availability toggle', () => {
  it('toggles a member from base to home and autosaves', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    // Alice is currently "בסיס"
    const aliceBasePill = screen.getAllByText('בסיס')[0]
    await user.click(aliceBasePill)

    await waitFor(() => {
      const member = getGroupById('g1')?.members.find((m) => m.name === 'Alice')
      expect(member?.availability).toBe('home')
    })
  })

  it('toggles a member from home to base and autosaves', async () => {
    const user = userEvent.setup()
    upsertGroup(
      makeGroup({
        id: 'g1',
        members: [{ id: 'm1', name: 'Alice', availability: 'home' }],
      }),
    )
    renderApp('/group/g1/edit')

    await user.click(screen.getByText('בית'))

    await waitFor(() => {
      const member = getGroupById('g1')?.members.find((m) => m.name === 'Alice')
      expect(member?.availability).toBe('base')
    })
  })
})

describe('GroupEditScreen — rename member', () => {
  it('renames a member in the details sheet and autosaves', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    await openMember(user, 'Alice')
    await user.click(screen.getByText('עריכה'))
    await user.click(screen.getByText('שינוי שם'))

    // Input should appear pre-filled with the current name
    const input = await screen.findByDisplayValue('Alice')
    await user.clear(input)
    await user.type(input, 'Alicia')
    await user.click(screen.getByText('סיום'))

    await waitFor(() => {
      const member = getGroupById('g1')?.members.find((m) => m.id === 'm1')
      expect(member?.name).toBe('Alicia')
    })
  })
})

describe('GroupEditScreen — member details', () => {
  const alice = () => getGroupById('g1')?.members.find((m) => m.id === 'm1')

  async function editAlice(details?: MemberDetails) {
    const user = userEvent.setup()
    upsertGroup(
      makeGroup({ members: [{ id: 'm1', name: 'Alice', availability: 'base', details }] }),
    )
    renderApp('/group/g1/edit')
    await openMember(user, 'Alice')
    await user.click(screen.getByText('עריכה'))
    return user
  }

  it('opens one row at a time, and a second tap closes it', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp('/group/g1/edit')
    const row = (name: string) => screen.getByRole('button', { name })

    await user.click(row('Alice'))
    expect(screen.getByText('אין עדיין פרטים')).toBeTruthy()
    await user.click(row('Bob'))
    expect(row('Alice').getAttribute('aria-expanded')).toBe('false')
    expect(row('Bob').getAttribute('aria-expanded')).toBe('true')
    await user.click(row('Bob'))
    expect(screen.queryByText('עריכה')).toBeNull()
  })

  it('saves a birthday without a year, habits and a note, and shows them in the row', async () => {
    const user = await editAlice()
    await user.selectOptions(screen.getByLabelText('יום'), '5')
    await user.selectOptions(screen.getByLabelText('חודש'), 'ינואר')
    await user.type(screen.getByLabelText('הרגלים'), 'גיטרה{Enter}')
    await user.type(screen.getByLabelText('הרגלים'), 'כדורגל{Enter}')
    await user.click(screen.getByLabelText('הסרת ההרגל כדורגל'))
    // Typed and never added: finishing must not lose it
    await user.type(screen.getByLabelText('הרגלים'), 'קפה בכל שעה')
    await user.click(screen.getByText('הוספת הערה'))
    await user.type(screen.getByLabelText('הערה'), 'עוגת גבינה')
    await user.click(screen.getByText('סיום'))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(alice()?.details).toEqual({
      birthday: { day: 5, month: 1 },
      habits: ['גיטרה', 'קפה בכל שעה'],
      note: 'עוגת גבינה',
    })
    for (const text of ['05/01', 'גיטרה, קפה בכל שעה', 'עוגת גבינה'])
      expect(screen.getByText(text)).toBeTruthy()
  })

  it('stops at half a birthday, and closing by ✕ keeps the old one and saves the rest', async () => {
    const birthday = { day: 30, month: 12, year: 2004 }
    const user = await editAlice({ birthday })
    await user.selectOptions(screen.getByLabelText('חודש'), '')
    await user.type(screen.getByLabelText('הרגלים'), 'גיטרה')
    await user.click(screen.getByText('סיום'))
    expect(screen.getByRole('alert').textContent).toBe('צריך לבחור יום וחודש')
    expect(alice()?.details).toEqual({ birthday })

    await user.click(screen.getByLabelText('סגור'))
    expect(alice()?.details).toEqual({ birthday, habits: ['גיטרה'] })
  })

  it('clears a day the new month does not have', async () => {
    const user = await editAlice({ birthday: { day: 31, month: 1 } })
    await user.selectOptions(screen.getByLabelText('חודש'), 'אפריל')
    expect((screen.getByLabelText('יום') as HTMLSelectElement).value).toBe('')
  })

  it('emptying everything leaves a member with no details', async () => {
    const user = await editAlice({ habits: ['גיטרה'], note: 'עוגה' })
    await user.click(screen.getByLabelText('הסרת ההרגל גיטרה'))
    await user.clear(screen.getByLabelText('הערה'))
    await user.click(screen.getByText('סיום'))
    expect(alice()).not.toHaveProperty('details')
    expect(screen.getByText('אין עדיין פרטים')).toBeTruthy()
  })
})

describe('GroupEditScreen — add member', () => {
  it('adds a new member with base availability and autosaves', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    await user.type(screen.getByPlaceholderText('הוסף חבר…'), 'Charlie')
    await user.click(screen.getByText('הוסף'))

    await waitFor(() => {
      const group = getGroupById('g1')
      expect(group?.members).toHaveLength(3)
      const charlie = group?.members.find((m) => m.name === 'Charlie')
      expect(charlie?.availability).toBe('base')
    })
  })

  it('says so when the name is already in the group (case-insensitive) and keeps it for fixing', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    await user.type(screen.getByPlaceholderText('הוסף חבר…'), 'alice')
    await user.click(screen.getByText('הוסף'))

    expect(screen.getByRole('status').textContent).toBe('"alice" כבר בקבוצה')
    expect(screen.getByDisplayValue('alice')).toBeTruthy()
    expect(getGroupById('g1')?.members).toHaveLength(2)
  })

  it('confirms an added name and stays in the box for the next one', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    const box = screen.getByPlaceholderText('הוסף חבר…')
    await user.type(box, 'Charlie')
    await user.click(screen.getByText('הוסף'))

    expect(screen.getByRole('status').textContent).toBe('"Charlie" נוסף לרשימה')
    expect(document.activeElement).toBe(box)
  })
})

describe('GroupEditScreen — delete member', () => {
  it('removes member after confirmation and autosaves', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    await openMember(user, 'Alice')
    await user.click(screen.getByLabelText('הסר חבר'))

    // Confirm dialog appears — click הסרה
    await user.click(await screen.findByText('הסרה'))

    await waitFor(() => {
      expect(getGroupById('g1')?.members).toHaveLength(1)
      expect(getGroupById('g1')?.members[0].name).toBe('Bob')
    })
  })
})

describe('GroupEditScreen — bulk add members', () => {
  it('opens bulk add textarea when toggle button is clicked', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    // Initially: group name input + add member input = 2 textboxes (no bulk textarea yet)
    const textboxesInitial = screen.getAllByRole('textbox')
    expect(textboxesInitial).toHaveLength(2)

    const bulkButton = screen.getByText('הוסף מספר חברים בבת אחת')
    await user.click(bulkButton)

    // After clicking, should have 3 textboxes (group name + add input + bulk textarea)
    const textboxesAfter = screen.getAllByRole('textbox')
    expect(textboxesAfter).toHaveLength(3)
  })

  it('adds multiple comma-separated names and autosaves', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    await user.click(screen.getByText('הוסף מספר חברים בבת אחת'))
    const textareas = screen.getAllByRole('textbox')
    const bulkTextarea = textareas[textareas.length - 1]
    await user.type(bulkTextarea, 'Charlie, David, Eve')

    const buttons = screen.getAllByText('הוסף')
    const bulkAddButton = buttons[buttons.length - 1]
    await user.click(bulkAddButton)

    await waitFor(() => {
      const group = getGroupById('g1')
      expect(group?.members).toHaveLength(5)
      expect(group?.members.map((m) => m.name)).toContain('Charlie')
      expect(group?.members.map((m) => m.name)).toContain('David')
      expect(group?.members.map((m) => m.name)).toContain('Eve')
    })
  })

  it('adds multiple newline-separated names and autosaves', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    await user.click(screen.getByText('הוסף מספר חברים בבת אחת'))
    const textareas = screen.getAllByRole('textbox')
    const bulkTextarea = textareas[textareas.length - 1]
    await user.type(bulkTextarea, 'Frank\nGrace\nHenry')

    const buttons = screen.getAllByText('הוסף')
    await user.click(buttons[buttons.length - 1])

    await waitFor(() => {
      const group = getGroupById('g1')
      expect(group?.members).toHaveLength(5)
      expect(group?.members.map((m) => m.name)).toEqual(['Alice', 'Bob', 'Frank', 'Grace', 'Henry'])
    })
  })

  it('filters out duplicates when bulk adding', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    await user.click(screen.getByText('הוסף מספר חברים בבת אחת'))
    const textareas = screen.getAllByRole('textbox')
    const bulkTextarea = textareas[textareas.length - 1]
    await user.type(bulkTextarea, 'Charlie\nCharlie\ncharlie\nDavid')

    const buttons = screen.getAllByText('הוסף')
    await user.click(buttons[buttons.length - 1])

    await waitFor(() => {
      const group = getGroupById('g1')
      expect(group?.members).toHaveLength(4)
    })
  })

  it('does not add names that already exist in the group (case-insensitive)', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    await user.click(screen.getByText('הוסף מספר חברים בבת אחת'))
    const textareas = screen.getAllByRole('textbox')
    const bulkTextarea = textareas[textareas.length - 1]
    await user.type(bulkTextarea, 'alice, bob, charlie')

    const buttons = screen.getAllByText('הוסף')
    await user.click(buttons[buttons.length - 1])

    await waitFor(() => {
      const group = getGroupById('g1')
      expect(group?.members).toHaveLength(3)
      expect(group?.members.map((m) => m.name)).toEqual(['Alice', 'Bob', 'charlie'])
    })
    expect(screen.getByRole('status').textContent).toBe('נוסף חבר אחד, 2 כבר היו בקבוצה')
  })

  it('closes bulk textarea after adding and clears input', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp('/group/g1/edit')

    await user.click(screen.getByText('הוסף מספר חברים בבת אחת'))
    const textboxes = screen.getAllByRole('textbox')
    const bulkTextarea = textboxes[textboxes.length - 1] // Last textbox is the bulk textarea
    await user.type(bulkTextarea, 'Charlie')

    const buttons = screen.getAllByText('הוסף')
    await user.click(buttons[buttons.length - 1]) // Last button is the bulk add button

    await waitFor(() => {
      // After adding, the member should be saved
      const group = getGroupById('g1')
      expect(group?.members).toHaveLength(3)
      expect(group?.members.map((m) => m.name)).toContain('Charlie')
      // After adding and closing, should be back to 2 textboxes (group name + add input)
      expect(screen.getAllByRole('textbox')).toHaveLength(2)
    })
  })

  it('all bulk-added members are initialized with base availability and warrior role', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1', members: [] }))
    renderApp('/group/g1/edit')

    await user.click(screen.getByText('הוסף מספר חברים בבת אחת'))
    const textareas = screen.getAllByRole('textbox')
    const bulkTextarea = textareas[textareas.length - 1]
    await user.type(bulkTextarea, 'Charlie, David')

    const buttons = screen.getAllByText('הוסף')
    await user.click(buttons[buttons.length - 1])

    await waitFor(() => {
      const group = getGroupById('g1')
      const charlie = group?.members.find((m) => m.name === 'Charlie')
      const david = group?.members.find((m) => m.name === 'David')
      expect(charlie?.availability).toBe('base')
      expect(charlie?.role).toBe('warrior')
      expect(david?.availability).toBe('base')
      expect(david?.role).toBe('warrior')
    })
  })
})

// ─── Group deletion from HomeScreen ──────────────────────────────────────────

describe('HomeScreen — delete group', () => {
  it('removes group after confirmation and updates the list', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1' }))
    renderApp()

    // Find the מחיקה button for the group card
    const groupCard = screen.getByText('מחלקה א').closest('li')!
    const deleteBtn = within(groupCard).getByRole('button', { name: 'מחיקה' })
    await user.click(deleteBtn)

    // Confirm dialog — click מחיקה within the dialog overlay
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByText('מחיקה'))

    await waitFor(() => {
      expect(getGroups()).toHaveLength(0)
    })

    // After deleting the last group, the welcome state should appear
    expect(screen.getByText('ברוך הבא! כדי להתחיל, צור קבוצת לוחמים שמורה')).toBeTruthy()
  })
})

// ─── Someone who shares the group changes it while this screen is open ────────

describe('GroupEditScreen — a change from outside', () => {
  const member = (id: string) => getGroupById('g1')!.members.find((m) => m.id === id)
  const fromOutside = (change: (group: Group) => Group) =>
    act(() => upsertGroup(change(getGroupById('g1')!)))

  it('shows at once, and no later edit here undoes it', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp('/group/g1/edit')
    fromOutside((g) => ({
      ...g,
      members: [
        { ...g.members[0], name: 'Alicia', availability: 'home' },
        { id: 'm3', name: 'Dan', availability: 'base' },
      ],
    }))
    expect(screen.queryByText('Bob')).toBeNull()

    await user.click(screen.getByText('בית'))
    await user.type(screen.getByPlaceholderText('הוסף חבר…'), 'dan{Enter}')
    expect(screen.getByRole('status').textContent).toBe('"dan" כבר בקבוצה')
    expect(getGroupById('g1')!.members).toMatchObject([
      { id: 'm1', name: 'Alicia', availability: 'base' },
      { id: 'm3', name: 'Dan' },
    ])
  })

  it('keeps the group name being typed until the field is left', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp('/group/g1/edit')
    const field = screen.getByLabelText('שם הקבוצה') as HTMLInputElement
    await user.type(field, ' ו')
    expect(getGroupById('g1')!.name).toBe('מחלקה א ו')
    fromOutside((g) => ({ ...g, name: 'אחר' }))
    expect(field.value).toBe('מחלקה א ו')
    await user.type(field, 'ב')
    expect(getGroupById('g1')!.name).toBe('מחלקה א וב')
    fromOutside((g) => ({ ...g, name: 'אחר' }))
    await user.tab()
    expect(field.value).toBe('אחר')
  })

  it('an open details sheet saves only what was edited in it', async () => {
    const user = userEvent.setup()
    const details = { birthday: { day: 1, month: 2 }, habits: ['גיטרה', 'ריצה'] }
    upsertGroup(
      makeGroup({ members: [{ id: 'm1', name: 'Alice', availability: 'base', details }] }),
    )
    renderApp('/group/g1/edit')
    await openMember(user, 'Alice')
    await user.click(screen.getByText('עריכה'))
    act(() => {
      updateMember('g1', 'm1', (m) => ({
        ...m,
        name: 'Alicia',
        availability: 'home',
        role: 'commander',
        details: { birthday: { day: 3, month: 4 }, habits: ['גיטרה', 'ריצה', 'קפה'] },
      }))
    })
    await user.click(screen.getByLabelText('הסרת ההרגל ריצה'))
    await user.type(screen.getByLabelText('הרגלים'), 'ציור')
    await user.click(screen.getByText('סיום'))
    expect(member('m1')).toEqual({
      id: 'm1',
      name: 'Alicia',
      availability: 'home',
      role: 'commander',
      details: { birthday: { day: 3, month: 4 }, habits: ['גיטרה', 'קפה', 'ציור'] },
    })
  })

  it('a member removed meanwhile does not come back from an open sheet', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp('/group/g1/edit')
    await openMember(user, 'Alice')
    await user.click(screen.getByText('עריכה'))
    await user.type(screen.getByLabelText('הרגלים'), 'גיטרה')
    fromOutside((g) => ({ ...g, members: g.members.slice(1) }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(getGroupById('g1')!.members.map((m) => m.id)).toEqual(['m2'])
  })
})
