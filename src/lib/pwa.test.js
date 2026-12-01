import { describe, it, expect, vi } from 'vitest'
import { isStandalone, refreshApp } from './pwa.js'

const fakeWin = ({ standalone, matches, registration } = {}) => ({
  matchMedia: () => ({ matches: Boolean(matches) }),
  navigator: {
    standalone,
    serviceWorker: registration
      ? { getRegistration: async () => registration }
      : undefined
  },
  location: { reload: vi.fn() }
})

describe('isStandalone', () => {
  it('is true for the standalone display mode', () => {
    expect(isStandalone(fakeWin({ matches: true }))).toBe(true)
  })

  it('is true for iOS home-screen apps', () => {
    expect(isStandalone(fakeWin({ standalone: true }))).toBe(true)
  })

  it('is false in a normal browser tab', () => {
    expect(isStandalone(fakeWin({}))).toBe(false)
    expect(isStandalone(fakeWin({ standalone: false }))).toBe(false)
  })

  it('is false without a window', () => {
    expect(isStandalone(null)).toBe(false)
  })
})

describe('refreshApp', () => {
  it('reloads straight away when there is no service worker', async () => {
    const win = fakeWin()
    await refreshApp({ win })
    expect(win.location.reload).toHaveBeenCalledOnce()
  })

  it('checks for an update, then reloads', async () => {
    const registration = { update: vi.fn(async () => {}) }
    const win = fakeWin({ registration })
    await refreshApp({ win })
    expect(registration.update).toHaveBeenCalledOnce()
    expect(win.location.reload).toHaveBeenCalledOnce()
  })

  it('still reloads when the update check fails (offline)', async () => {
    const registration = {
      update: vi.fn(async () => {
        throw new TypeError('Failed to fetch')
      })
    }
    const win = fakeWin({ registration })
    await refreshApp({ win })
    expect(win.location.reload).toHaveBeenCalledOnce()
  })

  it('waits for a newly installed version to activate before reloading', async () => {
    const listeners = []
    const worker = {
      state: 'installing',
      addEventListener: (_, fn) => listeners.push(fn),
      removeEventListener: vi.fn()
    }
    const registration = { update: async () => {}, installing: worker }
    const win = fakeWin({ registration })
    const p = refreshApp({ win, timeoutMs: 1000 })
    await new Promise(r => setTimeout(r, 20))
    expect(win.location.reload).not.toHaveBeenCalled()
    worker.state = 'activated'
    listeners.forEach(fn => fn())
    await p
    expect(win.location.reload).toHaveBeenCalledOnce()
  })

  it('does not wait forever for a stuck update', async () => {
    const worker = {
      state: 'installing',
      addEventListener: () => {},
      removeEventListener: () => {}
    }
    const win = fakeWin({
      registration: { update: async () => {}, installing: worker }
    })
    await refreshApp({ win, timeoutMs: 30 })
    expect(win.location.reload).toHaveBeenCalledOnce()
  })
})
