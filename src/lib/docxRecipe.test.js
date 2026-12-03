import { describe, it, expect, vi, beforeEach } from 'vitest'

const mock = vi.hoisted(() => ({ text: '' }))
vi.mock('mammoth', () => ({
  default: { extractRawText: async () => ({ value: mock.text }) }
}))

import { recipeFromDocxArrayBuffer } from './docxRecipe.js'

const parse = (text, fileName = 'מתכון.docx') => {
  mock.text = text
  return recipeFromDocxArrayBuffer('file1', fileName, new ArrayBuffer(0))
}

const TEMPLATE = `לביבות בטטה בתנור
הערה: להשרות לילה!
קטגוריה: מרקים
דרגת קושי: קל
מנות: 6

המרכיבים:
2 בטטות קלופות
2 כפות שמן זית
1/4 כוס קמח
1/2 כפית מלח

אופן ההכנה:
מחממים תנור ל 200 מעלות.

טורפים את הביצים בקערה.

מוסיפים שמן ואופים.`

describe('recipeFromDocxArrayBuffer', () => {
  beforeEach(() => {
    mock.text = ''
  })

  it('parses title and metadata', async () => {
    const r = await parse(TEMPLATE)
    expect(r.id).toBe('file1')
    expect(r.title).toBe('לביבות בטטה בתנור')
    expect(r.note).toBe('להשרות לילה!')
    expect(r.category).toBe('מרקים')
    expect(r.difficulty).toBe('קל')
    expect(r.servings).toBe(6)
  })

  it('parses ingredient amounts, fractions and units', async () => {
    const { ingredients } = await parse(TEMPLATE)
    expect(ingredients).toHaveLength(4)
    expect(ingredients[0]).toMatchObject({ amount: 2, unit: '' })
    expect(ingredients[1]).toMatchObject({
      name: 'שמן זית',
      amount: 2,
      unit: 'כפות'
    })
    expect(ingredients[2]).toMatchObject({ amount: 0.25, unit: 'כוס' })
    expect(ingredients[3]).toMatchObject({ amount: 0.5, unit: 'כפית' })
  })

  it('makes each blank-line separated block one section with one step', async () => {
    const { sections } = await parse(TEMPLATE)
    expect(sections).toHaveLength(3)
    expect(sections.every(s => s.steps.length === 1)).toBe(true)
    expect(sections[0].steps[0].text).toBe('מחממים תנור ל 200 מעלות.')
  })

  it('sets a step timer from a duration in the step text', async () => {
    const r = await parse(
      TEMPLATE.replace(
        'מוסיפים שמן ואופים.',
        'מוסיפים שמן ואופים בתנור כ 10 דקות מכל צד.'
      )
    )
    const timers = r.sections.flatMap(s => s.steps.map(st => st.timer))
    expect(timers).toEqual([null, null, 600])
  })

  it('assigns unique ids to ingredients and steps', async () => {
    const r = await parse(TEMPLATE)
    const ids = [
      ...r.ingredients.map(i => i.id),
      ...r.sections.flatMap(s => s.steps.map(st => st.id))
    ]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('supports several comma-separated categories', async () => {
    const r = await parse(
      TEMPLATE.replace('קטגוריה: מרקים', 'קטגוריה: מרקים, תוספות')
    )
    expect(r.categories).toEqual(['מרקים', 'תוספות'])
  })

  it('leaves servings null and category כללי when metadata is missing', async () => {
    const r = await parse(
      'מרק פשוט\n\nהמרכיבים:\n1 בצל\n\nאופן ההכנה:\nמבשלים.'
    )
    expect(r.servings).toBeNull()
    expect(r.category).toBe('כללי')
  })

  it('strips leading step numbers', async () => {
    const r = await parse(
      'מרק\n\nהמרכיבים:\n1 בצל\n\nאופן ההכנה:\n1. חותכים בצל\n\n2. מבשלים'
    )
    expect(r.sections.map(s => s.steps[0].text)).toEqual([
      'חותכים בצל',
      'מבשלים'
    ])
  })

  it('uses the file name when the document has no text', async () => {
    const r = await parse('', 'עוגת שוקולד.docx')
    expect(r.title).toBe('עוגת שוקולד')
  })

  it('turns an ingredient sub-header into its own group, not an ingredient', async () => {
    const r = await parse(`חזה עוף

מרכיבים:
חזה עוף נקי
למשחת התבלינים:
1 כף שמן זית
12/3 כוסות קמח

אופן ההכנה:
מערבבים.`)
    expect(r.ingredientSections.map(s => s.title)).toEqual([
      'מרכיבים',
      'למשחת התבלינים'
    ])
    expect(r.ingredients).toHaveLength(3)
    expect(r.ingredients.map(i => i.name)).not.toContain('למשחת התבלינים:')
    expect(r.ingredients[2]).toMatchObject({ amount: 1 + 2 / 3, unit: 'כוסות' })
  })
})
