import { describe, it, expect } from 'vitest'
import {
  TIMER_TTL_MS,
  adjustTimer,
  createTimer,
  pauseTimer,
  progressLeft,
  restoreTimers,
  settleTimer,
  startTimer,
  timeLeftMs
} from './timerState.js'

const info = {
  recipeId: 'r1',
  stepId: 's0-1',
  label: 'מרק',
  stepNumber: 1,
  seconds: 300
}
const T0 = 1_000_000

describe('timerState', () => {
  it('starts idle with the full time', () => {
    const t = createTimer(info, T0)
    expect(t).toMatchObject({
      key: 'r1:s0-1',
      status: 'idle',
      totalMs: 300_000
    })
    expect(timeLeftMs(t, T0 + 99_999)).toBe(300_000)
  })

  it('counts down against the clock once started', () => {
    const t = startTimer(createTimer(info, T0), T0)
    expect(t.status).toBe('running')
    expect(timeLeftMs(t, T0 + 100_000)).toBe(200_000)
    expect(progressLeft(t, T0 + 150_000)).toBe(0.5)
  })

  it('pauses with the time left, and resumes from it', () => {
    const running = startTimer(createTimer(info, T0), T0)
    const paused = pauseTimer(running, T0 + 100_000)
    expect(paused).toMatchObject({ status: 'paused', remainingMs: 200_000 })
    expect(timeLeftMs(paused, T0 + 999_999)).toBe(200_000)
    const resumed = startTimer(paused, T0 + 500_000)
    expect(timeLeftMs(resumed, T0 + 560_000)).toBe(140_000)
  })

  it('finishes exactly when the time is up, and only then', () => {
    const t = startTimer(createTimer(info, T0), T0)
    expect(settleTimer(t, T0 + 299_999)).toBe(t)
    expect(settleTimer(t, T0 + 300_000)).toMatchObject({
      status: 'done',
      remainingMs: 0
    })
  })

  it('adds and removes minutes in every state', () => {
    const idle = createTimer(info, T0)
    expect(timeLeftMs(adjustTimer(idle, 60, T0), T0)).toBe(360_000)
    const running = startTimer(idle, T0)
    const longer = adjustTimer(running, 60, T0 + 100_000)
    expect(timeLeftMs(longer, T0 + 100_000)).toBe(260_000)
    const paused = adjustTimer(pauseTimer(running, T0 + 100_000), -60, T0)
    expect(paused.remainingMs).toBe(140_000)
  })

  it('never goes below one second, and never past 100% progress', () => {
    const t = adjustTimer(createTimer(info, T0), -9999, T0)
    expect(timeLeftMs(t, T0)).toBe(1000)
    const longer = adjustTimer(createTimer(info, T0), 600, T0)
    expect(progressLeft(longer, T0)).toBe(1)
  })

  it('leaves a finished timer alone', () => {
    const done = settleTimer(
      startTimer(createTimer(info, T0), T0),
      T0 + 400_000
    )
    expect(adjustTimer(done, 60, T0 + 400_000)).toBe(done)
    expect(startTimer(done, T0 + 400_000)).toBe(done)
  })
})

describe('restoreTimers', () => {
  const running = startTimer(createTimer(info, T0), T0)

  it('keeps a timer that is still running', () => {
    const out = restoreTimers({ [running.key]: running }, T0 + 60_000)
    expect(out[running.key].status).toBe('running')
  })

  it('brings back a timer that finished while the app was closed as done', () => {
    const out = restoreTimers({ [running.key]: running }, T0 + 400_000)
    expect(out[running.key].status).toBe('done')
  })

  it('drops stale and invalid entries', () => {
    const out = restoreTimers(
      { a: running, b: { key: 'b' }, c: null },
      T0 + TIMER_TTL_MS + 1
    )
    expect(out).toEqual({})
    expect(restoreTimers('nope', T0)).toEqual({})
    expect(restoreTimers(null, T0)).toEqual({})
  })

  it('moves the step number out of an older timer name', () => {
    const old = { ...running, label: 'מרק עדשים · שלב 3' }
    delete old.stepNumber
    const out = restoreTimers({ [old.key]: old }, T0)
    expect(out[old.key]).toMatchObject({ label: 'מרק עדשים', stepNumber: 3 })
  })
})
