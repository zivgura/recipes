import { describe, it, expect } from 'vitest'
import { fmtAmt, annotateStep } from './recipeUtils.js'

const ltr = text => `\u2066${text}\u2069`

describe('fmtAmt', () => {
  it('returns an empty string for zero', () => {
    expect(fmtAmt(0, 1)).toBe('')
  })

  it('prints whole numbers without decimals', () => {
    expect(fmtAmt(2, 1)).toBe('2')
    expect(fmtAmt(1, 3)).toBe('3')
  })

  it('uses unicode fractions', () => {
    expect(fmtAmt(0.25, 1)).toBe(ltr('¼'))
    expect(fmtAmt(0.5, 1)).toBe(ltr('½'))
    expect(fmtAmt(0.75, 1)).toBe(ltr('¾'))
    expect(fmtAmt(1 / 3, 1)).toBe(ltr('⅓'))
    expect(fmtAmt(2 / 3, 1)).toBe(ltr('⅔'))
  })

  it('combines whole numbers and fractions', () => {
    expect(fmtAmt(1.5, 1)).toBe(ltr('1½'))
    expect(fmtAmt(2.25, 1)).toBe(ltr('2¼'))
  })

  it('applies the scale factor', () => {
    expect(fmtAmt(1, 0.5)).toBe(ltr('½'))
    expect(fmtAmt(0.5, 4)).toBe('2')
  })

  it('falls back to one decimal for odd amounts', () => {
    expect(fmtAmt(0.1, 1)).toBe('0.1')
    expect(fmtAmt(0.6, 1)).toBe('0.6')
  })
})

describe('annotateStep', () => {
  const onion = { id: 'i1', name: 'בצל', amount: 1, unit: '' }
  const oil = { id: 'i2', name: 'שמן זית', amount: 2, unit: 'כפות' }

  it('returns the text untouched when nothing matches', () => {
    expect(annotateStep('מערבבים היטב', [onion], 1)).toEqual([
      { text: 'מערבבים היטב' }
    ])
  })

  it('splits text around a matched ingredient', () => {
    const segments = annotateStep('חותכים בצל דק', [onion], 1)
    expect(segments.map(s => s.text)).toEqual(['חותכים ', 'בצל', ' דק'])
    expect(segments[1].ingredient).toBe(onion)
    expect(segments[1].formattedAmount).toBe('1')
  })

  it('includes the unit and scales the amount', () => {
    const segments = annotateStep('מוסיפים שמן', [oil], 2)
    const match = segments.find(s => s.ingredient)
    expect(match.text).toBe('שמן')
    expect(match.formattedAmount).toBe('4 כפות')
  })

  it('skips ingredients with no amount and no unit', () => {
    const pinch = { id: 'i3', name: 'מלח', amount: 0, unit: '' }
    expect(annotateStep('מוסיפים מלח', [pinch], 1)).toEqual([
      { text: 'מוסיפים מלח' }
    ])
  })

  it('shows only the unit for amount-less ingredients that have one', () => {
    const salt = { id: 'i3', name: 'מלח', amount: 0, unit: 'קורט' }
    const match = annotateStep('מוסיפים מלח', [salt], 1).find(s => s.ingredient)
    expect(match.formattedAmount).toBe('קורט')
  })

  it('does not produce overlapping matches', () => {
    const segments = annotateStep('שמן זית', [oil], 1)
    expect(segments.map(s => s.text).join('')).toBe('שמן זית')
  })
})
