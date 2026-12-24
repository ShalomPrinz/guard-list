/**
 * E2E tests for StandbyScreen (כיתת כוננות).
 * All tests use an in-memory localStorage mock; no real DOM storage is touched.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import StandbyScreen, { formatStandbyText } from '@/features/standby/screens/StandbyScreen'
import HomeScreen from '@/app/HomeScreen'
import { upsertGroup } from '@/features/groups/storage/groups'
import type { Group } from '@/shared/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function renderStandby(initialPath = '/standby') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/standby" element={<StandbyScreen />} />
        <Route path="/schedule/new/step1" element={<div>שלב 1</div>} />
        <Route path="/statistics" element={<div>סטטיסטיקות</div>} />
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
      { id: 'm3', name: 'Charlie', availability: 'home' },
    ],
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

afterEach(() => {
  vi.unstubAllGlobals()
})

// ─── formatStandbyText unit tests ─────────────────────────────────────────────

describe('formatStandbyText', () => {
  it('wraps title in bold markdown asterisks', () => {
    const text = formatStandbyText('כיתת כוננות', ['Alice', 'Bob', 'Charlie'])
    expect(text).toBe('*כיתת כוננות*\n\n1. Alice\n2. Bob\n3. Charlie')
  })

  it('returns only bold title and empty line when no names selected', () => {
    const text = formatStandbyText('כיתת כוננות', [])
    expect(text).toBe('*כיתת כוננות*\n')
  })

  it('uses custom title in bold', () => {
    const text = formatStandbyText('כוננות לילה', ['David'])
    expect(text).toBe('*כוננות לילה*\n\n1. David')
  })

  it('appends note after dash when provided (time mode)', () => {
    const text = formatStandbyText('כיתת כוננות', ['Alice'], undefined, 'החל מהשעה 22:00')
    expect(text).toBe('*כיתת כוננות* - החל מהשעה 22:00\n\n1. Alice')
  })

  it('renders freetext body as quote block below title when freetextBody provided', () => {
    const text = formatStandbyText('כיתת כוננות', ['Alice'], undefined, undefined, 'הכנה לאימון')
    expect(text).toBe('*כיתת כוננות*\n\n> הכנה לאימון\n\n1. Alice')
  })

  it('freetext quote block appears before commander line', () => {
    const text = formatStandbyText('כיתת כוננות', ['Alice'], 'Bob', undefined, 'הכנה לאימון')
    expect(text).toBe('*כיתת כוננות*\n\n> הכנה לאימון\n\nמפקד: Bob\n\n1. Alice')
  })

  it('no dash when note is undefined', () => {
    const text = formatStandbyText('כיתת כוננות', ['Alice'], undefined, undefined)
    expect(text).toContain('*כיתת כוננות*')
    expect(text).not.toContain(' - ')
  })

  it('includes commander line before warriors', () => {
    const text = formatStandbyText('כיתת כוננות', ['Alice'], 'Bob', 'החל מהשעה 20:00')
    expect(text).toBe('*כיתת כוננות* - החל מהשעה 20:00\n\nמפקד: Bob\n\n1. Alice')
  })
})

/** Opens the folded title and note fields. */
async function openHeadline(user = userEvent.setup()) {
  await user.click(screen.getByRole('button', { name: /^כותרת והערה/ }))
}

// ─── Rendering ────────────────────────────────────────────────────────────────

describe('StandbyScreen — rendering', () => {
  it('renders all base members as selected checkboxes', () => {
    upsertGroup(makeGroup())
    renderStandby()

    const aliceCheckbox = screen.getByRole('checkbox', { name: 'Alice' })
    const bobCheckbox = screen.getByRole('checkbox', { name: 'Bob' })
    expect(aliceCheckbox).toBeTruthy()
    expect(bobCheckbox).toBeTruthy()
    expect((aliceCheckbox as HTMLInputElement).checked).toBe(true)
    expect((bobCheckbox as HTMLInputElement).checked).toBe(true)
  })

  it('renders home members as grayed out and non-selectable (no checkbox)', () => {
    upsertGroup(makeGroup())
    renderStandby()

    // Charlie is "home" — should not have a checkbox
    expect(screen.queryByRole('checkbox', { name: 'Charlie' })).toBeNull()
    // Charlie name should still be visible
    expect(screen.getByText('Charlie')).toBeTruthy()
  })

  it('shows the title input pre-filled with "כיתת כוננות"', async () => {
    upsertGroup(makeGroup())
    renderStandby()

    await openHeadline()
    const input = screen.getByDisplayValue('כיתת כוננות')
    expect(input).toBeTruthy()
  })

  it('shows back button', () => {
    upsertGroup(makeGroup())
    renderStandby()
    expect(screen.getByRole('button', { name: 'חזרה' })).toBeTruthy()
  })

  it('shows WhatsApp action buttons', () => {
    upsertGroup(makeGroup())
    renderStandby()
    expect(screen.getByText('העתק לוואצאפ')).toBeTruthy()
    expect(screen.getByText('שלח בוואצאפ')).toBeTruthy()
  })
})

// ─── Selection behavior ───────────────────────────────────────────────────────

describe('StandbyScreen — checkbox interaction', () => {
  it('deselecting a member removes them from the output', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    // Spy on clipboard to capture output
    let clipboardText = ''
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t
        },
      },
    })

    renderStandby()

    // Deselect Bob
    const bobCheckbox = screen.getByRole('checkbox', { name: 'Bob' })
    await user.click(bobCheckbox)
    expect((bobCheckbox as HTMLInputElement).checked).toBe(false)

    // Copy to clipboard and verify Bob is absent
    await user.click(screen.getByText('העתק לוואצאפ'))
    expect(clipboardText).toContain('Alice')
    expect(clipboardText).not.toContain('Bob')
  })
})

// ─── Commander ────────────────────────────────────────────────────────────────

describe('StandbyScreen — commander', () => {
  function renderWithCommanders() {
    upsertGroup(
      makeGroup({
        members: [
          { id: 'c1', name: 'Dana', availability: 'base', role: 'commander' },
          { id: 'c2', name: 'Eli', availability: 'base', role: 'commander' },
          { id: 'm1', name: 'Alice', availability: 'base' },
        ],
      }),
    )
    renderStandby()
  }
  const commander = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
  const preview = () => document.querySelector('pre')?.textContent

  it('tapping the picked commander again clears the pick and leaves them at base', async () => {
    const user = userEvent.setup()
    renderWithCommanders()

    // A tap on the name goes through the row's label, so it must toggle exactly once.
    await user.click(screen.getByText('Dana'))
    expect(commander('Dana').checked).toBe(true)
    expect(preview()).toContain('מפקד: Dana')

    await user.click(screen.getByText('Dana'))
    expect(commander('Dana').checked).toBe(false)
    expect(commander('Dana').disabled).toBe(false)
    expect(preview()).not.toContain('מפקד')
    expect(preview()).toContain('1. Alice')
  })

  it('picking another commander replaces the first', async () => {
    const user = userEvent.setup()
    renderWithCommanders()

    await user.click(commander('Dana'))
    await user.click(commander('Eli'))
    expect(commander('Dana').checked).toBe(false)
    expect(commander('Eli').checked).toBe(true)
    expect(preview()).toContain('מפקד: Eli')
  })

  it('Space picks and clears the focused commander', async () => {
    const user = userEvent.setup()
    renderWithCommanders()

    commander('Dana').focus()
    await user.keyboard(' ')
    expect(commander('Dana').checked).toBe(true)
    await user.keyboard(' ')
    expect(commander('Dana').checked).toBe(false)
  })
})

// ─── Select all / Deselect all ────────────────────────────────────────────────

describe('StandbyScreen — select all / deselect all', () => {
  it('"בחר הכל" selects all available (base) members', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderStandby()

    // First deselect Alice manually
    await user.click(screen.getByRole('checkbox', { name: 'Alice' }))
    expect((screen.getByRole('checkbox', { name: 'Alice' }) as HTMLInputElement).checked).toBe(
      false,
    )

    // Now click "בחר הכל"
    await user.click(screen.getByText('בחר הכל'))
    expect((screen.getByRole('checkbox', { name: 'Alice' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: 'Bob' }) as HTMLInputElement).checked).toBe(true)
  })

  it('"בטל הכל" deselects all available members', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderStandby()

    // Initially all selected → button reads "בטל הכל"
    await user.click(screen.getByText('בטל הכל'))
    expect((screen.getByRole('checkbox', { name: 'Alice' }) as HTMLInputElement).checked).toBe(
      false,
    )
    expect((screen.getByRole('checkbox', { name: 'Bob' }) as HTMLInputElement).checked).toBe(false)
  })

  it('button label toggles between "בחר הכל" and "בטל הכל"', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderStandby()

    // All selected → label is "בטל הכל"
    expect(screen.getByText('בטל הכל')).toBeTruthy()

    // Deselect one → label switches to "בחר הכל"
    await user.click(screen.getByRole('checkbox', { name: 'Alice' }))
    expect(screen.getByText('בחר הכל')).toBeTruthy()
  })
})

// ─── WhatsApp text format ─────────────────────────────────────────────────────

describe('StandbyScreen — WhatsApp output format', () => {
  it('produces a bold title with default note (time mode 22:00)', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    let clipboardText = ''
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t
        },
      },
    })

    renderStandby()

    await user.click(screen.getByText('העתק לוואצאפ'))
    expect(clipboardText).toBe('*כיתת כוננות* - החל מהשעה 22:00\n\n1. Alice\n2. Bob')
  })

  it('uses the custom title in bold from the input field', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    let clipboardText = ''
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t
        },
      },
    })

    renderStandby()

    await openHeadline(user)
    const titleInput = screen.getByDisplayValue('כיתת כוננות')
    await user.clear(titleInput)
    await user.type(titleInput, 'כוננות לילה')

    await user.click(screen.getByText('העתק לוואצאפ'))
    expect(clipboardText.startsWith('*כוננות לילה*')).toBe(true)
  })
})

// ─── Multiple groups ──────────────────────────────────────────────────────────

describe('StandbyScreen — multiple groups', () => {
  it('shows a group selector dropdown when multiple groups exist', () => {
    upsertGroup(makeGroup({ id: 'g1', name: 'מחלקה א' }))
    upsertGroup({
      id: 'g2',
      name: 'מחלקה ב',
      members: [{ id: 'm4', name: 'David', availability: 'base' }],
      createdAt: new Date().toISOString(),
    })
    renderStandby()

    const select = screen.getByRole('combobox')
    expect(select).toBeTruthy()
    expect(within(select as HTMLElement).getByText('מחלקה א')).toBeTruthy()
    expect(within(select as HTMLElement).getByText('מחלקה ב')).toBeTruthy()
  })

  it('selecting a different group updates the member list', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ id: 'g1', name: 'מחלקה א' }))
    upsertGroup({
      id: 'g2',
      name: 'מחלקה ב',
      members: [{ id: 'm4', name: 'David', availability: 'base' }],
      createdAt: new Date().toISOString(),
    })
    renderStandby()

    // Initially shows group 1 members
    expect(screen.getByText('Alice')).toBeTruthy()

    // Switch to group 2
    await user.selectOptions(screen.getByRole('combobox'), 'g2')

    // Now shows group 2 member
    expect(screen.queryByText('Alice')).toBeNull()
    expect(screen.getByText('David')).toBeTruthy()
  })

  it('does not show group selector when only one group exists', () => {
    upsertGroup(makeGroup())
    renderStandby()

    expect(screen.queryByRole('combobox')).toBeNull()
  })
})

// ─── Note feature ─────────────────────────────────────────────────────────────

describe('StandbyScreen — note section', () => {
  it('renders note section with "הוסף הערה" switch on by default', async () => {
    upsertGroup(makeGroup())
    renderStandby()

    await openHeadline()
    const noteSwitch = screen.getByRole('switch', { name: 'הוסף הערה' })
    expect(noteSwitch.getAttribute('aria-checked')).toBe('true')
  })

  it('shows mode buttons when note is enabled', async () => {
    upsertGroup(makeGroup())
    renderStandby()

    await openHeadline()
    expect(screen.getByText('שעת התחלה')).toBeTruthy()
    expect(screen.getByText('טקסט חופשי')).toBeTruthy()
  })

  it('disabling note removes dash from clipboard output', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    let clipboardText = ''
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t
        },
      },
    })

    renderStandby()

    await openHeadline(user)
    // Disable note
    await user.click(screen.getByRole('switch', { name: 'הוסף הערה' }))

    await user.click(screen.getByText('העתק לוואצאפ'))
    expect(clipboardText).toBe('*כיתת כוננות*\n\n1. Alice\n2. Bob')
    expect(clipboardText).not.toContain(' - ')
  })

  it('time mode appends "החל מהשעה 22:00" by default', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    let clipboardText = ''
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t
        },
      },
    })

    renderStandby()

    await user.click(screen.getByText('העתק לוואצאפ'))
    expect(clipboardText).toContain('החל מהשעה 22:00')
  })

  it('switching to freetext mode and typing produces freetext note', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    let clipboardText = ''
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t
        },
      },
    })

    renderStandby()

    await openHeadline(user)
    // Switch to freetext mode
    await user.click(screen.getByText('טקסט חופשי'))

    // Type note text
    const textInput = screen.getByPlaceholderText('הזן טקסט חופשי...')
    await user.type(textInput, 'בדיקה')

    await user.click(screen.getByText('העתק לוואצאפ'))
    expect(clipboardText).not.toContain(' - ')
    expect(clipboardText).toContain('> בדיקה')
  })

  it('freetext mode with empty input produces no note (no dash)', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    let clipboardText = ''
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t
        },
      },
    })

    renderStandby()

    await openHeadline(user)

    // Switch to freetext mode (leave empty)
    await user.click(screen.getByText('טקסט חופשי'))

    await user.click(screen.getByText('העתק לוואצאפ'))
    expect(clipboardText).not.toContain(' - ')
  })
})

// ─── Pencil-edit UX ──────────────────────────────────────────────────────────

describe('StandbyScreen — pencil-edit WhatsApp preview', () => {
  it('shows pencil button when hasOutput is true', () => {
    upsertGroup(makeGroup())
    renderStandby()

    expect(screen.getByRole('button', { name: 'ערוך טקסט' })).toBeTruthy()
  })

  it('clicking pencil opens textarea with current text', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderStandby()

    await user.click(screen.getByRole('button', { name: 'ערוך טקסט' }))

    const textarea = document.querySelector('textarea') as HTMLTextAreaElement
    expect(textarea.value).toContain('כיתת כוננות')
    expect(textarea.value).toContain('Alice')
  })

  it('confirms custom text and shows it in preview', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderStandby()

    await user.click(screen.getByRole('button', { name: 'ערוך טקסט' }))

    const textarea = document.querySelector('textarea') as HTMLTextAreaElement
    await user.clear(textarea)
    await user.type(textarea, 'טקסט מותאם אישית')

    await user.click(screen.getByText('אשר'))

    const pre = document.querySelector('pre')
    expect(pre?.textContent?.trim()).toBe('טקסט מותאם אישית')
  })

  it('confirmed custom text is used for copy', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    let clipboardText = ''
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t
        },
      },
    })

    renderStandby()

    await user.click(screen.getByRole('button', { name: 'ערוך טקסט' }))
    const textarea = document.querySelector('textarea') as HTMLTextAreaElement
    await user.clear(textarea)
    await user.type(textarea, 'העתק זה')
    await user.click(screen.getByText('אשר'))

    await user.click(screen.getByText('העתק לוואצאפ'))
    expect(clipboardText).toBe('העתק זה')
  })

  it('"בטל" discards changes and restores previous display', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderStandby()

    await user.click(screen.getByRole('button', { name: 'ערוך טקסט' }))
    const textarea = document.querySelector('textarea') as HTMLTextAreaElement
    await user.clear(textarea)
    await user.type(textarea, 'שינוי שיבוטל')
    await user.click(screen.getByText('בטל'))

    const pre = document.querySelector('pre')
    expect(pre?.textContent).toContain('Alice')
    expect(pre?.textContent).not.toContain('שינוי שיבוטל')
  })

  it('"↩ חזור לטקסט המקורי" resets to auto-generated text', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderStandby()

    // Edit and confirm
    await user.click(screen.getByRole('button', { name: 'ערוך טקסט' }))
    const textarea = document.querySelector('textarea') as HTMLTextAreaElement
    await user.clear(textarea)
    await user.type(textarea, 'טקסט ידני')
    await user.click(screen.getByText('אשר'))

    // Revert button should appear
    const revertBtn = screen.getByText('חזור לטקסט המקורי')
    await user.click(revertBtn)

    // Auto-generated text restored
    const pre = document.querySelector('pre')
    expect(pre?.textContent).toContain('Alice')
    expect(pre?.textContent).not.toContain('טקסט ידני')
    // Revert button gone
    expect(screen.queryByText('חזור לטקסט המקורי')).toBeNull()
  })

  it('revert button restores auto-generated text for copy', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    let clipboardText = ''
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: {
        writeText: async (t: string) => {
          clipboardText = t
        },
      },
    })

    renderStandby()

    // Edit, confirm, then revert
    await user.click(screen.getByRole('button', { name: 'ערוך טקסט' }))
    const textarea = document.querySelector('textarea') as HTMLTextAreaElement
    await user.clear(textarea)
    await user.type(textarea, 'ידני')
    await user.click(screen.getByText('אשר'))
    await user.click(screen.getByText('חזור לטקסט המקורי'))

    await user.click(screen.getByText('העתק לוואצאפ'))
    expect(clipboardText).toContain('Alice')
    expect(clipboardText).not.toContain('ידני')
  })
})

// ─── Back navigation ──────────────────────────────────────────────────────────

describe('StandbyScreen — back navigation', () => {
  it('clicking Back returns to HomeScreen', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderStandby()

    await user.click(screen.getByRole('button', { name: 'חזרה' }))

    // HomeScreen should be rendered (shows "קבוצות שמורות" section)
    expect(screen.getByText('קבוצות שמורות')).toBeTruthy()
  })
})

// ─── HomeScreen button ────────────────────────────────────────────────────────

describe('HomeScreen — כיתת כוננות button', () => {
  it('shows the כיתת כוננות button when groups exist', () => {
    upsertGroup(makeGroup())

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/standby" element={<StandbyScreen />} />
          <Route path="/schedule/new/step1" element={<div>שלב 1</div>} />
          <Route path="/statistics" element={<div>סטטיסטיקות</div>} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('כיתת כוננות')).toBeTruthy()
  })

  it('does not show כיתת כוננות button in welcome state (no groups)', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomeScreen />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.queryByText('כיתת כוננות')).toBeNull()
  })

  it('clicking כיתת כוננות navigates to StandbyScreen', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/standby" element={<StandbyScreen />} />
          <Route path="/schedule/new/step1" element={<div>שלב 1</div>} />
          <Route path="/statistics" element={<div>סטטיסטיקות</div>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.click(screen.getByText('כיתת כוננות'))

    // StandbyScreen should render
    expect(screen.getByRole('heading', { name: 'כיתת כוננות' })).toBeTruthy()
  })
})
