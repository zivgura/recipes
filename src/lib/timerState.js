/**
 * Pure state logic for step timers (no React, no storage, no clock): every
 * function takes `now` (ms epoch) and returns a new timer object.
 *
 * A timer is created lazily on first interaction (start or ±1 min). Until then
 * a step simply shows its default duration.
 *
 * @typedef {'idle' | 'running' | 'paused' | 'done'} TimerStatus
 * @typedef {{
 *   key: string,
 *   recipeId: string,
 *   stepId: string,
 *   label: string,
 *   stepNumber?: number,
 *   seconds: number,
 *   status: TimerStatus,
 *   totalMs: number,
 *   remainingMs: number,
 *   endAt: number | null,
 *   updatedAt: number
 * }} Timer
 */

/** Timers untouched for this long are dropped (the next cooking session starts fresh). */
export const TIMER_TTL_MS = 24 * 60 * 60 * 1000
const MIN_MS = 1000
const STATUSES = ['idle', 'running', 'paused', 'done']

export const timerKey = (recipeId, stepId) => `${recipeId}:${stepId}`

/**
 * @param {{ recipeId: string, stepId: string, label: string, stepNumber?: number, seconds: number }} info
 * @param {number} now
 * @returns {Timer}
 */
export function createTimer(
  { recipeId, stepId, label, stepNumber = null, seconds },
  now
) {
  const ms = seconds * 1000
  return {
    key: timerKey(recipeId, stepId),
    recipeId,
    stepId,
    label,
    stepNumber,
    seconds,
    status: 'idle',
    totalMs: ms,
    remainingMs: ms,
    endAt: null,
    updatedAt: now
  }
}

/** Milliseconds left, for any status. */
export function timeLeftMs(timer, now) {
  if (timer.status === 'running') return Math.max(0, timer.endAt - now)
  if (timer.status === 'done') return 0
  return timer.remainingMs
}

/** Fraction of the time left, 1 → 0 (for a progress bar). */
export function progressLeft(timer, now) {
  if (timer.totalMs <= 0) return 0
  return Math.min(1, timeLeftMs(timer, now) / timer.totalMs)
}

export function startTimer(timer, now) {
  if (timer.status !== 'idle' && timer.status !== 'paused') return timer
  return {
    ...timer,
    status: 'running',
    endAt: now + timer.remainingMs,
    updatedAt: now
  }
}

export function pauseTimer(timer, now) {
  if (timer.status !== 'running') return timer
  return {
    ...timer,
    status: 'paused',
    remainingMs: timeLeftMs(timer, now),
    endAt: null,
    updatedAt: now
  }
}

/**
 * Add or remove seconds, never going below one second. The total grows with
 * the remaining time so the progress bar never exceeds 100%.
 */
export function adjustTimer(timer, deltaSeconds, now) {
  if (timer.status === 'done') return timer
  const left = timeLeftMs(timer, now)
  const next = Math.max(MIN_MS, left + deltaSeconds * 1000)
  const totalMs = Math.max(next, timer.totalMs + (next - left))
  return timer.status === 'running'
    ? { ...timer, endAt: now + next, totalMs, updatedAt: now }
    : { ...timer, remainingMs: next, totalMs, updatedAt: now }
}

/** Mark a running timer whose time is up as done; any other timer is returned as is. */
export function settleTimer(timer, now) {
  if (timer.status === 'running' && timer.endAt <= now) {
    return {
      ...timer,
      status: 'done',
      remainingMs: 0,
      endAt: null,
      updatedAt: now
    }
  }
  return timer
}

/** Started and not yet cleared: running, paused or done. */
export const isActive = timer => timer.status !== 'idle'

const isTimer = value =>
  !!value &&
  typeof value === 'object' &&
  typeof value.key === 'string' &&
  typeof value.recipeId === 'string' &&
  typeof value.stepId === 'string' &&
  typeof value.label === 'string' &&
  Number.isFinite(value.seconds) &&
  value.seconds > 0 &&
  STATUSES.includes(value.status) &&
  Number.isFinite(value.totalMs) &&
  Number.isFinite(value.remainingMs) &&
  Number.isFinite(value.updatedAt) &&
  (value.status !== 'running' || Number.isFinite(value.endAt))

/**
 * Timers saved before the step number had its own field kept it at the end of
 * the name ("מרק · שלב 3"), where a long name hides it. Split it out.
 */
function withStepNumber(timer) {
  if (timer.stepNumber) return timer
  const m = /^(.+) · \D*(\d+)$/.exec(timer.label)
  return m ? { ...timer, label: m[1], stepNumber: Number(m[2]) } : timer
}

/**
 * Timers from storage: invalid or stale entries are dropped, and timers that
 * finished while the app was closed come back as done.
 * @param {unknown} raw parsed JSON
 * @param {number} now
 * @returns {Record<string, Timer>}
 */
export function restoreTimers(raw, now) {
  /** @type {Record<string, Timer>} */
  const out = {}
  if (!raw || typeof raw !== 'object') return out
  for (const value of Object.values(raw)) {
    if (!isTimer(value) || now - value.updatedAt > TIMER_TTL_MS) continue
    out[value.key] = settleTimer(withStepNumber(value), now)
  }
  return out
}
