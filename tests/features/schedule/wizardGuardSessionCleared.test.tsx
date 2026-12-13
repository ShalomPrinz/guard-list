/**
 * Regression: a guarded wizard step whose session is cleared while it is on screen must redirect
 * to /fallback. Its hooks used to run after the guard's early return, so React threw on hook order.
 */
import { useState } from 'react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { WizardProvider, useWizard, DEFAULT_TIME_CONFIG } from '@/features/schedule/WizardContext'
import Step2_Time from '@/features/schedule/screens/Step2_Time'
import Step3_Order from '@/features/schedule/screens/Step3_Order'
import FallbackScreen from '@/app/FallbackScreen'
import { createLocalStorageMock } from '@/shared/testing/localStorageMock'
import { upsertGroup } from '@/features/groups/storage/groups'
import type { WizardSession } from '@/shared/types'

const SESSION: WizardSession = {
  mode: 'new',
  groupId: 'g1',
  groupName: 'מחלקה א',
  stations: [
    {
      config: { id: 's1', name: 'עמדה 1', type: 'time-based' },
      participants: [],
      startTime: '14:00',
      startDate: '2026-01-01',
    },
  ],
  timeConfig: { ...DEFAULT_TIME_CONFIG, startTime: '14:00', endTime: '18:00' },
  scheduleName: 'רשימת שמירה',
  date: '2026-01-01',
}

// Mounts the step once a session exists and keeps it mounted after `reset` clears the session.
function Harness({ step }: { step: React.ReactNode }) {
  const { initSession, resetSession } = useWizard()
  const [started, setStarted] = useState(false)
  if (!started)
    return (
      <button
        onClick={() => {
          initSession(SESSION)
          setStarted(true)
        }}
      >
        init
      </button>
    )
  return (
    <>
      <button onClick={resetSession}>reset</button>
      {step}
    </>
  )
}

function renderStep(path: string, step: React.ReactNode) {
  return render(
    <WizardProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={path} element={<Harness step={step} />} />
          <Route path="/fallback" element={<FallbackScreen />} />
        </Routes>
      </MemoryRouter>
    </WizardProvider>,
  )
}

beforeEach(() => {
  vi.stubGlobal('localStorage', createLocalStorageMock())
  upsertGroup({
    id: 'g1',
    name: 'מחלקה א',
    members: [
      { id: 'm1', name: 'Alice', availability: 'base' },
      { id: 'm2', name: 'Bob', availability: 'base' },
    ],
    createdAt: new Date().toISOString(),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('wizard step guards — session cleared while on screen', () => {
  it.each([
    ['Step2_Time', '/schedule/new/step2', <Step2_Time key="2" />],
    ['Step3_Order', '/schedule/new/step3', <Step3_Order key="3" />],
  ])('%s redirects to /fallback without throwing', async (_name, path, step) => {
    const user = userEvent.setup()
    renderStep(path, step)
    await user.click(screen.getByText('init'))
    await user.click(screen.getByText('reset'))
    await waitFor(() => expect(screen.getByText(/לא ברור איך הגעת לפה/)).toBeTruthy())
  })
})
