import { describe, it, expect, vi } from 'vitest'
import { onActivateKey } from './a11yUtils.js'

const keyEvent = (key, same = true) => {
  const el = {}
  return {
    key,
    target: same ? el : {},
    currentTarget: el,
    preventDefault: vi.fn()
  }
}

describe('onActivateKey', () => {
  it.each(['Enter', ' '])('activates on %j', key => {
    const activate = vi.fn()
    const e = keyEvent(key)
    onActivateKey(activate)(e)
    expect(activate).toHaveBeenCalledOnce()
    expect(e.preventDefault).toHaveBeenCalled()
  })

  it('ignores other keys', () => {
    const activate = vi.fn()
    onActivateKey(activate)(keyEvent('a'))
    expect(activate).not.toHaveBeenCalled()
  })

  it('ignores keys pressed on nested controls', () => {
    const activate = vi.fn()
    onActivateKey(activate)(keyEvent('Enter', false))
    expect(activate).not.toHaveBeenCalled()
  })
})
