import {
  adjustTimer,
  createTimer,
  isActive,
  pauseTimer,
  restoreTimers,
  settleTimer,
  startTimer,
  timerKey
} from './timerState.js'
import { alertTimerDone } from './timerAlert.js'

export const TIMERS_STORAGE_KEY = 'rcp_timers_v1'
const TICK_MS = 250

function defaultStorage() {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/**
 * A small external store for step timers: one source of truth shared by the
 * timer in each step and the timer bar, saved to storage so timers survive
 * ticking a step, leaving the recipe and reloading the page.
 *
 * `getSnapshot()` returns `{ timers, now }` and changes whenever a timer
 * changes or a running timer's displayed second changes, which is what
 * `useSyncExternalStore` needs.
 *
 * @param {{
 *   storage?: Storage,
 *   now?: () => number,
 *   onDone?: (timer: import('./timerState.js').Timer) => void
 * }} [options]
 */
export function createTimerStore({
  storage = defaultStorage(),
  now = Date.now,
  onDone = () => {}
} = {}) {
  /** @type {Record<string, import('./timerState.js').Timer>} */
  let timers = load()
  let snapshot = { timers, now: now() }
  let signature = ''
  let interval = null
  const listeners = new Set()

  function load() {
    try {
      const raw = storage?.getItem(TIMERS_STORAGE_KEY)
      return raw ? restoreTimers(JSON.parse(raw), now()) : {}
    } catch {
      return {}
    }
  }

  function persist() {
    try {
      const active = Object.fromEntries(
        Object.entries(timers).filter(([, timer]) => isActive(timer))
      )
      if (Object.keys(active).length) {
        storage?.setItem(TIMERS_STORAGE_KEY, JSON.stringify(active))
      } else {
        storage?.removeItem(TIMERS_STORAGE_KEY)
      }
    } catch {}
  }

  function emit() {
    snapshot = { timers, now: now() }
    for (const listener of listeners) listener()
  }

  const running = () =>
    Object.values(timers).filter(timer => timer.status === 'running')

  function syncTicker() {
    const needed = running().length > 0
    if (needed && !interval) interval = setInterval(tick, TICK_MS)
    else if (!needed && interval) {
      clearInterval(interval)
      interval = null
    }
  }

  function commit(next) {
    timers = next
    persist()
    syncTicker()
    signature = displaySignature()
    emit()
  }

  // Changes whenever a running timer shows a different second.
  function displaySignature() {
    const at = now()
    return running()
      .map(timer => `${timer.key}:${Math.ceil((timer.endAt - at) / 1000)}`)
      .join('|')
  }

  function tick() {
    const at = now()
    const finished = []
    let next = timers
    for (const timer of running()) {
      const settled = settleTimer(timer, at)
      if (settled !== timer) {
        if (next === timers) next = { ...timers }
        next[timer.key] = settled
        finished.push(settled)
      }
    }
    if (finished.length) {
      commit(next)
      for (const timer of finished) onDone(timer)
    } else {
      const sig = displaySignature()
      if (sig !== signature) {
        signature = sig
        emit()
      }
    }
  }

  const withTimer = (info, change) => {
    const at = now()
    const key = timerKey(info.recipeId, info.stepId)
    const timer = timers[key] ?? createTimer(info, at)
    const changed = change(timer, at)
    if (changed !== timer || !timers[key]) {
      commit({ ...timers, [key]: changed })
    }
  }

  syncTicker()
  signature = displaySignature()

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSnapshot: () => snapshot,
    /** Start, or resume a paused timer. */
    start: info => withTimer(info, startTimer),
    pause: info => withTimer(info, pauseTimer),
    /** Add or remove seconds (before or while running). */
    adjust: (info, deltaSeconds) =>
      withTimer(info, (timer, at) => adjustTimer(timer, deltaSeconds, at)),
    /** Back to the step's default time, not started. Also dismisses a finished timer. */
    clear(key) {
      if (!timers[key]) return
      const rest = { ...timers }
      delete rest[key]
      commit(rest)
    },
    /** Re-check running timers now, for example when the page becomes visible. */
    tick,
    /** Re-read storage, for example after another tab changed it. */
    reload() {
      timers = load()
      syncTicker()
      signature = displaySignature()
      emit()
    }
  }
}

export const timerStore = createTimerStore({ onDone: alertTimerDone })

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') timerStore.tick()
  })
  window.addEventListener('storage', event => {
    if (event.key === TIMERS_STORAGE_KEY) timerStore.reload()
  })
}
