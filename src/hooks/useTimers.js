import { useMemo, useSyncExternalStore } from 'react'
import { timerStore } from '../lib/timerStore.js'
import {
  createTimer,
  isActive,
  timeLeftMs,
  timerKey
} from '../lib/timerState.js'
import { primeAlerts } from '../lib/timerAlert.js'

/** Every timer that was started and not cleared, finished ones first. */
export function useActiveTimers() {
  const { timers, now } = useSyncExternalStore(
    timerStore.subscribe,
    timerStore.getSnapshot
  )
  const list = useMemo(() => {
    const rank = { done: 0, running: 1, paused: 2 }
    return Object.values(timers)
      .filter(isActive)
      .sort(
        (a, b) =>
          rank[a.status] - rank[b.status] ||
          timeLeftMs(a, now) - timeLeftMs(b, now)
      )
  }, [timers, now])
  return { timers: list, now }
}

/**
 * One step's timer: its state (a default idle timer until first used) and the
 * actions on it.
 * @param {{ recipeId: string, stepId: string, label: string, stepNumber?: number, seconds: number }} info
 */
export function useStepTimer({ recipeId, stepId, label, stepNumber, seconds }) {
  const { timers, now } = useSyncExternalStore(
    timerStore.subscribe,
    timerStore.getSnapshot
  )
  const key = timerKey(recipeId, stepId)
  const timer =
    timers[key] ??
    createTimer({ recipeId, stepId, label, stepNumber, seconds }, now)
  const info = { recipeId, stepId, label, stepNumber, seconds }
  return {
    timer,
    now,
    start: () => {
      primeAlerts()
      timerStore.start(info)
    },
    pause: () => timerStore.pause(info),
    adjust: deltaSeconds => timerStore.adjust(info, deltaSeconds),
    clear: () => timerStore.clear(key)
  }
}

export const timerActions = {
  start: info => {
    primeAlerts()
    timerStore.start(info)
  },
  pause: info => timerStore.pause(info),
  adjust: (info, deltaSeconds) => timerStore.adjust(info, deltaSeconds),
  clear: key => timerStore.clear(key)
}
