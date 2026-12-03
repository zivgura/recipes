import { describe, it, expect, vi } from 'vitest'

const mock = vi.hoisted(() => ({ text: '' }))
vi.mock('mammoth', () => ({
  default: { extractRawText: async () => ({ value: mock.text }) }
}))

import { recipeFromDocxArrayBuffer } from './docxRecipe.js'
import { annotateStep } from '../utils/recipeUtils.js'

// The real quiche from the recipes folder: butter, salt, eggs-ish items appear
// in both the dough and the filling.
const QUICHE = `קיש עגבניות

קטגוריה: תוספות

דרגת קושי: בינוני

מרכיבים לבצק:

12/3 כוסות קמח (200 גרם)

100 גרם חמאה

3/4 כפית מלח

1 חלמון

4-5 כפות מים קרים

מרכיבים למלית:

2 כפות חמאה

1 בצל, קצוץ דק

1 ק"ג עגבניות קלופות וקצוצות גס

מלח ופלפל

קורט קורנית (טימין)

1 עלה דפנה

3/4 כוס שמנת סויה

2 ביצים

אופן ההכנה:

מחממים תנור לחום גבוה (200 מעלות).

מכינים את הבצק: מערבבים את הקמח, החמאה המרוככת, המלח, החלמון ו4 כפות מים. מניחים במקרר ל30 דקות לפני השימוש.

בינתיים מכינים את המלית: ממיסים את החמאה במחבת, מוסיפים את הבצל ומבשלים על אש נמוכה.

מוסיפים את העגבניות, המלח, הפלפל, הקורנית ועלה הדפנה ומבשלים כ 15 דקות.

טורפים את הביצים עם השמנת ומערבבים עם תערובת העגבניות.

ממיסים את החמאה ומורחים.`

const load = async text => {
  mock.text = text
  return recipeFromDocxArrayBuffer('f', 'קיש.docx', new ArrayBuffer(0))
}
const shown = (text, recipe, section) =>
  annotateStep(text, recipe.ingredients, 1, section)
    .filter(s => s.ingredient)
    // fractions carry invisible direction marks: drop them to compare text
    .map(s => `${s.text}(${s.formattedAmount})`.replace(/[\u2066-\u2069]/g, ''))

describe('the same ingredient in two ingredient groups', () => {
  it('tags ingredients with their group and steps with the group they work on', async () => {
    const r = await load(QUICHE)
    expect(new Set(r.ingredients.map(i => i.section))).toEqual(
      new Set(['מרכיבים לבצק', 'מרכיבים למלית'])
    )
    const steps = r.sections.flatMap(s => s.steps)
    const bySnippet = snippet => steps.find(s => s.text.includes(snippet))
    // names the group
    expect(bySnippet('מכינים את הבצק').section).toBe('מרכיבים לבצק')
    expect(bySnippet('מכינים את המלית').section).toBe('מרכיבים למלית')
    // decided by the other ingredients in the step
    expect(bySnippet('מוסיפים את העגבניות').section).toBe('מרכיבים למלית')
    // no clue of its own → continues the previous step
    expect(bySnippet('טורפים את הביצים').section).toBe('מרכיבים למלית')
  })

  it('shows the amount of the right group in each step', async () => {
    const r = await load(QUICHE)
    const steps = r.sections.flatMap(s => s.steps)
    const step = snippet => steps.find(s => s.text.includes(snippet))
    const out = snippet => {
      const s = step(snippet)
      return shown(s.text, r, s.section)
    }
    expect(out('מערבבים את הקמח')).toContain('החמאה(100 גרם)')
    expect(out('מערבבים את הקמח')).toContain('המלח(¾ כפית)')
    expect(out('ממיסים את החמאה במחבת')).toContain('החמאה(2 כפות)')
  })

  it('says nothing for the filling salt, which has no amount (never the dough salt)', async () => {
    const r = await load(QUICHE)
    const s = r.sections
      .flatMap(x => x.steps)
      .find(x => x.text.includes('מוסיפים את העגבניות'))
    expect(shown(s.text, r, s.section).some(x => x.startsWith('המלח'))).toBe(
      false
    )
  })

  it('shows both amounts with the group names when nothing settles it', async () => {
    const r = await load(QUICHE)
    expect(shown('מוסיפים חמאה', r)).toEqual([
      'חמאה(בצק: 100 גרם · מלית: 2 כפות)'
    ])
  })

  it('"@group" after a word picks the group, and is hidden', async () => {
    const r = await load(QUICHE)
    const segs = annotateStep(
      'ממיסים את החמאה@בצק',
      r.ingredients,
      1,
      'מרכיבים למלית'
    )
    expect(segs.map(s => s.text).join('')).toBe('ממיסים את החמאה')
    expect(segs.find(s => s.ingredient).formattedAmount).toBe('100 גרם')
    // "ל" in front of the group name works too
    const segs2 = annotateStep('את החמאה@למלית', r.ingredients, 1)
    expect(segs2.find(s => s.ingredient).formattedAmount).toBe('2 כפות')
  })

  it('leaves recipes with one ingredient group alone', async () => {
    const r = await load(`מרק

מרכיבים:

2 בצלים

אופן ההכנה:

קוצצים את הבצלים.`)
    expect(r.ingredients[0].section).toBeUndefined()
    expect(r.sections[0].steps[0].section).toBeUndefined()
  })
})
