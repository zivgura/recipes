import { describe, it, expect } from 'vitest'
import { annotateStep } from '../utils/recipeUtils.js'
import { parseIngredientLines } from './ingredientParser.js'

const ingredients = lines => parseIngredientLines(lines)
/** Mentions as "word(amount)" so a test reads like the app shows it. */
const mentions = (text, lines, scale = 1) =>
  annotateStep(text, ingredients(lines), scale)
    .filter(s => s.ingredient)
    .map(s => `${s.text}(${s.formattedAmount})`)

describe('how a step names an ingredient', () => {
  it('matches the definite article and plural against the written name', () => {
    expect(
      mentions('מוסיפים את הבטטות המגוררות', ['2 בטטות קלופות ומגוררות דק'])
    ).toEqual(['הבטטות(2)'])
  })

  it('matches conjunction and preposition prefixes', () => {
    expect(
      mentions('מטגנים את הבשר והבצלים', ['1 ק״ג בשר בקר טחון', '2 בצלים'])
    ).toEqual(['הבשר(1 ק״ג)', 'והבצלים(2)'])
  })

  it('matches singular in the step against plural in the list', () => {
    expect(mentions('ממלאים טורטיה', ['10 טורטיות'])).toEqual(['טורטיה(10)'])
  })

  it('prefers the longest phrase and annotates it once', () => {
    expect(mentions('מורחים שמן זית ושמן זית', ['2 כפות שמן זית'])).toEqual([
      'שמן זית(2 כפות)'
    ])
  })

  it('scales the amount', () => {
    expect(mentions('מוסיפים שמן', ['2 כפות שמן זית'], 2)).toEqual([
      'שמן(4 כפות)'
    ])
  })
})

describe('words that must not match', () => {
  it('ignores descriptors, measures and generic words in the name', () => {
    // "דק" is a descriptor of the sweet potato, and a piece of "דקות".
    const lines = ['2 בטטות קלופות ומגוררות דק']
    expect(mentions('אופים כ 10 דקות מכל צד', lines)).toEqual([])
    expect(mentions('הבטטות קלופות', lines)).toEqual(['הבטטות(2)'])
  })

  it('does not match inside another word', () => {
    expect(mentions('מלחמה', ['1 כפית מלח'])).toEqual([])
    expect(mentions('הים', ['1 כפית מלח ים גס'])).toEqual([])
  })

  it('does not read the verb "שמים" as "ש" + "מים"', () => {
    expect(mentions('מטגנים ושמים בצד', ['4 כוסות מים רותחים'])).toEqual([])
    expect(mentions('כשהמים מתאדים', ['4 כוסות מים רותחים'])).toEqual([
      'כשהמים(4 כוסות)'
    ])
  })

  it('ignores what comes after "בלי" / "עם" in a name', () => {
    expect(mentions('מוציאים את עלה הדפנה', ['8 ענפי סלרי בלי עלים'])).toEqual(
      []
    )
  })

  it('does not trigger on a generic noun alone', () => {
    const lines = ['4 כפות רוטב רימונים']
    expect(mentions('מכינים את הרוטב', lines)).toEqual([])
    expect(mentions('מוסיפים רוטב רימונים', lines)).toEqual([
      'רוטב רימונים(4 כפות)'
    ])
  })

  it('never shows an amount after the catch-all word "תבלינים"', () => {
    const lines = ['2 כפות תערובת תבלינים: בהרט, כורכום, כמון']
    expect(mentions('מוסיפים את התבלינים', lines)).toEqual([])
    expect(mentions('מוסיפים תבלין', ['1 כפית תבלין'])).toEqual([])
  })

  it('still matches the individual spices', () => {
    expect(mentions('מוסיפים את הכורכום', ['1 כפית כורכום'])).toEqual([
      'הכורכום(1 כפית)'
    ])
  })

  it('skips ingredients that have no amount to show', () => {
    expect(mentions('מוסיפים מלח', ['מלח ים גס'])).toEqual([])
  })
})

describe('ambiguity', () => {
  it('uses the colour to pick between similar ingredients', () => {
    const lines = ['1 כוס עדשים שחורות', '2 כוסות עדשים כתומות']
    expect(mentions('מבשלים את העדשים הכתומות', lines)).toEqual([
      'העדשים הכתומות(2 כוסות)'
    ])
  })

  it('says nothing when two different ingredients fit equally', () => {
    expect(
      mentions('מוסיפים את העוף', ['500 גרם עוף טחון', '4 כפות ציר עוף'])
    ).toEqual([])
  })

  it('shows every amount when the list repeats one ingredient', () => {
    expect(
      mentions('ממיסים את החמאה', ['100 גרם חמאה', '2 כפות חמאה'])
    ).toEqual(['החמאה(100 גרם / 2 כפות)'])
  })
})

describe('when the step already says it', () => {
  it('skips a mention that already has its quantity', () => {
    expect(mentions('מוסיפים 4 כפות מים', ['6 כוסות מים'])).toEqual([])
    expect(mentions('מוסיפים 2 עגבניות', ['4 עגבניות'])).toEqual([])
  })

  it('skips an ingredient the step leaves out', () => {
    expect(mentions('מחממים מחבת (ללא תוספת שמן)', ['1 כף שמן זית'])).toEqual(
      []
    )
  })

  it('annotates each ingredient once per step', () => {
    expect(mentions('מטגנים בצל ואז מוסיפים בצל', ['1 בצל'])).toEqual([
      'בצל(1)'
    ])
  })
})

describe('Hebrew spelling', () => {
  it('handles final letters when adding a plural (לימון → לימונים)', () => {
    expect(mentions('סוחטים את הלימונים', ['2 לימון'])).toEqual(['הלימונים(2)'])
    expect(mentions('סוחטים את הלימון', ['2 לימונים'])).toEqual(['הלימון(2)'])
  })
})

describe('markup written by the recipe author', () => {
  it('{…} in a step shows the words but never an amount, and hides the braces', () => {
    const segments = annotateStep(
      'מוסיפים {המים} ואז את הבצל',
      ingredients(['6 כוסות מים', '1 בצל']),
      1
    )
    expect(segments.map(s => s.text).join('')).toBe('מוסיפים המים ואז את הבצל')
    expect(segments.filter(s => s.ingredient).map(s => s.text)).toEqual([
      'הבצל'
    ])
  })

  it('removes the braces even when nothing matches', () => {
    expect(annotateStep('מערבבים {היטב}', ingredients(['1 בצל']), 1)).toEqual([
      { text: 'מערבבים היטב' }
    ])
  })

  it('(=alias) on an ingredient line adds names steps may use', () => {
    const lines = ['1 כפית אגוז מוסקט (=מוסקט)']
    expect(mentions('מגרדים קצת מוסקט', lines)).toEqual(['מוסקט(1 כפית)'])
  })

  it('(=-) on an ingredient line turns its amount off in steps', () => {
    expect(mentions('מוסיפים מלח', ['1 כפית מלח (=-)'])).toEqual([])
  })
})
