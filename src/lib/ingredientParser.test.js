import { describe, it, expect } from 'vitest'
import {
  isIngredientSubHeader,
  parseIngredientLine,
  parseIngredientLines
} from './ingredientParser.js'

const p = line => {
  const { name, amount, unit } = parseIngredientLine(line, 0)
  return { name, amount, unit }
}

describe('parseIngredientLine', () => {
  it('reads whole numbers, decimals and plain fractions', () => {
    expect(p('2 ביצים')).toEqual({ name: 'ביצים', amount: 2, unit: '' })
    expect(p('2.5 כוסות אורז יסמין')).toEqual({
      name: 'אורז יסמין',
      amount: 2.5,
      unit: 'כוסות'
    })
    expect(p('1/4 כוס קמח (אפשר קמח מצה)')).toMatchObject({
      amount: 0.25,
      unit: 'כוס'
    })
  })

  it('reads a mixed number that Word glued together ("12/3" = 1⅔)', () => {
    expect(p('12/3 כוסות קמח (200 גרם)')).toMatchObject({
      amount: 1 + 2 / 3,
      unit: 'כוסות'
    })
    expect(p('3/4 כפית מלח')).toMatchObject({ amount: 0.75 })
  })

  it('reads unicode fractions', () => {
    expect(p('⅔ כוס חלב או מים חמימים')).toMatchObject({ amount: 2 / 3 })
    expect(p('1½ כוסות סוכר')).toMatchObject({ amount: 1.5 })
    expect(p('1 ½ כוסות סוכר')).toMatchObject({ amount: 1.5 })
  })

  it('reads Hebrew number words', () => {
    expect(p('חצי כפית פלפל')).toEqual({
      name: 'פלפל',
      amount: 0.5,
      unit: 'כפית'
    })
    expect(p('רבע כפית כורכום')).toMatchObject({ amount: 0.25 })
    expect(p('כף וחצי סוכר')).toEqual({
      name: 'סוכר',
      amount: 1.5,
      unit: 'כף'
    })
    expect(p('צנצנת וחצי עלי גפן במי מלח')).toMatchObject({
      amount: 1.5,
      unit: 'צנצנת'
    })
  })

  it('treats a leading unit as one of it', () => {
    expect(p('כוס עדשים שחורות')).toEqual({
      name: 'עדשים שחורות',
      amount: 1,
      unit: 'כוס'
    })
  })

  it('splits a unit glued to the number', () => {
    expect(p('1ק״ג בשר בקר טחון')).toEqual({
      name: 'בשר בקר טחון',
      amount: 1,
      unit: 'ק״ג'
    })
  })

  it('keeps the low end of a range and the range in the name', () => {
    expect(p('4-5 כפות מים קרים')).toEqual({
      name: 'מים קרים (4-5)',
      amount: 4,
      unit: 'כפות'
    })
  })

  it('does not invent an amount when none is written', () => {
    expect(p('חזה עוף נקי וחצוי')).toEqual({
      name: 'חזה עוף נקי וחצוי',
      amount: 0,
      unit: ''
    })
    expect(p('מלח ים גס')).toMatchObject({ amount: 0, unit: '' })
  })

  it('keeps "a pinch / a bit" as a label with no number', () => {
    expect(p('קורט פלפל לבן')).toEqual({
      name: 'פלפל לבן',
      amount: 0,
      unit: 'קורט'
    })
    expect(p('מעט אגוז מוסקט')).toMatchObject({ amount: 0, unit: 'מעט' })
    expect(p('חופן נענע מיובשת')).toMatchObject({ amount: 0, unit: 'חופן' })
  })
})

describe('parseIngredientLines', () => {
  it('splits "X ו-Y" and comma lists that have no quantity', () => {
    const out = parseIngredientLines(['מלח ופלפל', 'סוכר, קינמון וקורנפלור'])
    expect(out.map(i => i.name)).toEqual([
      'מלח',
      'פלפל',
      'סוכר',
      'קינמון',
      'קורנפלור'
    ])
    expect(new Set(out.map(i => i.id)).size).toBe(out.length)
  })

  it('keeps "label: items" and quantified lines whole', () => {
    const out = parseIngredientLines([
      'תערובת תבלינים: בהרט, כורכום, כמון',
      '1 בצל, קצוץ דק'
    ])
    expect(out).toHaveLength(2)
  })
})

describe('isIngredientSubHeader', () => {
  it('recognises a titled group of ingredients', () => {
    expect(isIngredientSubHeader('למשחת התבלינים:')).toBe(true)
    expect(isIngredientSubHeader('2 כפות שמן:')).toBe(false)
    expect(isIngredientSubHeader('תערובת תבלינים: בהרט, כמון')).toBe(false)
  })
})

describe('matcher tags on an ingredient line', () => {
  it('keeps the display name clean and stores the aliases', () => {
    const ing = parseIngredientLine('2 ביצים (=ביצה, ביצי)', 0)
    expect(ing).toMatchObject({
      name: 'ביצים',
      amount: 2,
      aliases: ['ביצה', 'ביצי']
    })
  })

  it('(=-) means never annotate', () => {
    expect(parseIngredientLine('קורט מלח (=-)', 0)).toMatchObject({
      name: 'מלח',
      unit: 'קורט',
      noAnnotate: true
    })
  })

  it('does not split a tagged line', () => {
    const out = parseIngredientLines(['מלח ופלפל (=-)'])
    expect(out).toHaveLength(1)
  })

  it('leaves ordinary parentheses alone', () => {
    expect(parseIngredientLine('1 בצל (גדול)', 0).name).toBe('בצל (גדול)')
  })
})
