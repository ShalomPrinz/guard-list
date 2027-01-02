// Global test setup — runs before every test file
// Runs before modules are imported, so IS_COARSE in TimePicker.tsx evaluates correctly.
import { beforeEach, vi } from 'vitest'
import { createLocalStorageMock } from './shared/testing/localStorageMock'

// Mock cloudStorage globally so no test ever makes a real network call.
vi.mock('./services/cloudStorage', () => ({
  kvGet: vi.fn().mockResolvedValue(null),
  kvSet: vi.fn().mockResolvedValue('done'),
  kvDel: vi.fn().mockResolvedValue('done'),
  kvBatch: vi.fn((changes: unknown[]) =>
    Promise.resolve({ count: changes.length, result: 'done' }),
  ),
  kvDelAll: vi.fn().mockResolvedValue(undefined),
  kvMGet: vi.fn((keys: string[]) => Promise.resolve(keys.map(() => null))),
  kvList: vi.fn().mockResolvedValue([]),
  kvGroupLeave: vi.fn().mockResolvedValue('ok'),
  kvGroupGetMembers: vi.fn().mockResolvedValue(null),
  kvListGuestCitationsLatest: vi.fn().mockResolvedValue([]),
  // No server to share through; a test that shares mocks services/sharing.
  kvCollectionSync: vi.fn().mockRejectedValue(new Error('no server')),
  kvSharedGroup: vi.fn().mockRejectedValue(new Error('no server')),
  kvBirthdayPush: vi.fn().mockRejectedValue(new Error('no server')),
  isKvAvailable: false,
}))

// Every test starts from a fresh in-memory localStorage; a test that needs its own handle passes one to the storage helpers.
beforeEach(() => {
  vi.stubGlobal('localStorage', createLocalStorageMock())
})

window.scrollTo = vi.fn()
Element.prototype.scrollIntoView = vi.fn()

// Mock IntersectionObserver
globalThis.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
})) as unknown as typeof IntersectionObserver

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})
