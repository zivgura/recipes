import { describe, it, expect } from 'vitest'
import { formatClock, remainingSeconds } from './timerUtils.js'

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

describe('formatClock', () => {
  it('pads minutes and seconds', () => {
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(65)).toBe('01:05')
    expect(formatClock(1200)).toBe('20:00')
  })

  it('shows hours from an hour up', () => {
    expect(formatClock(3600)).toBe('1:00:00')
    expect(formatClock(5400)).toBe('1:30:00')
  })

  it('never shows a negative time', () => {
    expect(formatClock(-5)).toBe('00:00')
  })
})
