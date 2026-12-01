import { describe, it, expect } from 'vitest'
import {
  readProgress,
  writeProgress,
  PROGRESS_TTL_MS
} from './recipeProgress.js'

const fakeStorage = () => {
  const m = new Map()
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, v),
    removeItem: k => m.delete(k),
    size: () => m.size
  }
}

describe('recipe progress', () => {
  it('returns defaults when nothing is saved', () => {
    expect(readProgress('r1', 0, fakeStorage())).toEqual({
      scale: 1,
      done: {},
      checkedIngs: {}
    })
  })

  it('round-trips saved progress', () => {
    const st = fakeStorage()
    const p = { scale: 2, done: { s1: true }, checkedIngs: { i1: true } }
    writeProgress('r1', p, 1000, st)
    expect(readProgress('r1', 2000, st)).toEqual(p)
  })

  it('keeps recipes separate', () => {
    const st = fakeStorage()
    writeProgress('a', { scale: 2, done: {}, checkedIngs: {} }, 0, st)
    expect(readProgress('b', 0, st).scale).toBe(1)
  })

  it('drops progress older than the TTL', () => {
    const st = fakeStorage()
    writeProgress('r1', { scale: 2, done: {}, checkedIngs: {} }, 0, st)
    expect(readProgress('r1', PROGRESS_TTL_MS + 1, st).scale).toBe(1)
  })

  it('removes the entry when progress is back to default', () => {
    const st = fakeStorage()
    writeProgress('r1', { scale: 2, done: {}, checkedIngs: {} }, 0, st)
    writeProgress(
      'r1',
      { scale: 1, done: { s1: false }, checkedIngs: {} },
      0,
      st
    )
    expect(st.size()).toBe(0)
  })

  it('ignores corrupt data', () => {
    const st = fakeStorage()
    st.setItem('rcp_progress_v1_r1', '{not json')
    expect(readProgress('r1', 0, st).scale).toBe(1)
  })

  it('does not throw when storage is unavailable', () => {
    expect(() =>
      writeProgress('r1', { scale: 2, done: {}, checkedIngs: {} }, 0, undefined)
    ).not.toThrow()
    expect(readProgress('r1', 0, undefined).scale).toBe(1)
  })
})
