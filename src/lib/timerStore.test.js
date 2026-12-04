import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createTimerStore, TIMERS_STORAGE_KEY } from './timerStore.js'

const info = {
  recipeId: 'r1',
  stepId: 's0-0',
  label: 'מרק',
  stepNumber: 1,
  seconds: 60
}
const KEY = 'r1:s0-0'

function memoryStorage(initial = {}) {
  const data = { ...initial }
  return {
    getItem: k => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = String(v)
    },
    removeItem: k => {
      delete data[k]
    },
    data
  }
}

describe('createTimerStore', () => {
  let clock
  beforeEach(() => {
    vi.useFakeTimers()
    clock = 5_000_000
  })
  afterEach(() => vi.useRealTimers())

  const make = (options = {}) => {
    const storage = options.storage ?? memoryStorage()
    const onDone = options.onDone ?? vi.fn()
    const store = createTimerStore({ storage, now: () => clock, onDone })
    return { store, storage, onDone }
  }
  const advance = ms => {
    clock += ms
    vi.advanceTimersByTime(ms)
  }

  it('runs a timer to zero, calls onDone once, and keeps it as done', () => {
    const { store, onDone } = make()
    store.start(info)
    expect(store.getSnapshot().timers[KEY].status).toBe('running')
    advance(59_000)
    expect(onDone).not.toHaveBeenCalled()
    advance(1_000)
    expect(store.getSnapshot().timers[KEY].status).toBe('done')
    advance(10_000)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('notifies subscribers when the displayed second changes', () => {
    const { store } = make()
    const listener = vi.fn()
    store.subscribe(listener)
    store.start(info)
    listener.mockClear()
    advance(1000)
    expect(listener).toHaveBeenCalled()
  })

  it('pauses, adds a minute and resumes', () => {
    const { store } = make()
    store.start(info)
    advance(20_000)
    store.pause(info)
    advance(60_000)
    store.adjust(info, 60)
    const t = store.getSnapshot().timers[KEY]
    expect(t).toMatchObject({ status: 'paused', remainingMs: 100_000 })
  })

  it('clear sends the timer back to its default', () => {
    const { store } = make()
    store.adjust(info, 60)
    expect(store.getSnapshot().timers[KEY]).toBeDefined()
    store.clear(KEY)
    expect(store.getSnapshot().timers[KEY]).toBeUndefined()
  })

  it('saves started timers and brings them back after a reload', () => {
    const first = make()
    first.store.start(info)
    advance(10_000)
    const second = make({ storage: first.storage })
    const t = second.store.getSnapshot().timers[KEY]
    expect(t.status).toBe('running')
    advance(50_000)
    expect(second.store.getSnapshot().timers[KEY].status).toBe('done')
  })

  it('does not call onDone for a timer that finished while the app was closed', () => {
    const first = make()
    first.store.start(info)
    clock += 120_000
    const second = make({ storage: first.storage })
    expect(second.store.getSnapshot().timers[KEY].status).toBe('done')
    expect(second.onDone).not.toHaveBeenCalled()
  })

  it('removes the saved entry once nothing is started', () => {
    const { store, storage } = make()
    store.start(info)
    expect(storage.data[TIMERS_STORAGE_KEY]).toBeDefined()
    store.clear(KEY)
    expect(storage.data[TIMERS_STORAGE_KEY]).toBeUndefined()
  })

  it('survives broken storage', () => {
    const storage = memoryStorage({ [TIMERS_STORAGE_KEY]: '{not json' })
    const { store } = make({ storage })
    expect(store.getSnapshot().timers).toEqual({})
  })
})
