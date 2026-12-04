import { describe, it, expect, vi, beforeEach } from 'vitest'

let callback
const observe = vi.fn()
const unobserve = vi.fn()

class FakeObserver {
  constructor(cb) {
    callback = cb
  }
  observe = observe
  unobserve = unobserve
}

describe('stepVisibility', () => {
  let mod
  beforeEach(async () => {
    vi.resetModules()
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    mod = await import('./stepVisibility.js')
  })

  const report = (target, ratio) =>
    callback([{ target, intersectionRatio: ratio }])

  it('counts a timer as on screen only when fully visible', () => {
    const el = {}
    mod.watchStepTimer('r:s1', el)
    expect(observe).toHaveBeenCalledWith(el)
    report(el, 0.5)
    expect(mod.getOnScreen().has('r:s1')).toBe(false)
    report(el, 1)
    expect(mod.getOnScreen().has('r:s1')).toBe(true)
    report(el, 0)
    expect(mod.getOnScreen().has('r:s1')).toBe(false)
  })

  it('tells subscribers, with a new set each time', () => {
    const el = {}
    const listener = vi.fn()
    mod.subscribeOnScreen(listener)
    mod.watchStepTimer('r:s1', el)
    const before = mod.getOnScreen()
    report(el, 1)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(mod.getOnScreen()).not.toBe(before)
    report(el, 1)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('forgets a step that stops being watched', () => {
    const el = {}
    const stop = mod.watchStepTimer('r:s1', el)
    report(el, 1)
    stop()
    expect(unobserve).toHaveBeenCalledWith(el)
    expect(mod.getOnScreen().has('r:s1')).toBe(false)
  })

  it('answers at once from where the element is', () => {
    vi.stubGlobal('innerHeight', 800)
    vi.stubGlobal('innerWidth', 400)
    const inView = {
      getBoundingClientRect: () => ({
        top: 10,
        bottom: 60,
        left: 10,
        right: 50,
        width: 40
      })
    }
    const below = {
      getBoundingClientRect: () => ({
        top: 790,
        bottom: 840,
        left: 10,
        right: 50,
        width: 40
      })
    }
    mod.watchStepTimer('a', inView)
    mod.watchStepTimer('b', below)
    expect(mod.getOnScreen().has('a')).toBe(true)
    expect(mod.getOnScreen().has('b')).toBe(false)
  })

  it('does nothing without an element', () => {
    expect(() => mod.watchStepTimer('r:s1', null)()).not.toThrow()
  })
})
