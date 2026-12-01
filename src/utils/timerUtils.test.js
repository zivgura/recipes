import { describe, it, expect } from 'vitest'
import { remainingSeconds } from './timerUtils.js'

describe('remainingSeconds', () => {
  it('counts whole seconds left', () => {
    expect(remainingSeconds(10_000, 0)).toBe(10)
  })

  it('rounds partial seconds up', () => {
    expect(remainingSeconds(10_000, 9_001)).toBe(1)
  })

  it('stays correct after a long gap (e.g. the phone slept)', () => {
    expect(remainingSeconds(600_000, 590_000)).toBe(10)
  })

  it('never goes below zero', () => {
    expect(remainingSeconds(1_000, 5_000)).toBe(0)
    expect(remainingSeconds(1_000, 1_000)).toBe(0)
  })
})
