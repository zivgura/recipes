import {
  buildIngredientIndex,
  findMentions,
  parseStepMarkup
} from '../lib/ingredientMatcher.js'

/**
 * Wrap text in a left-to-right isolate (U+2066 ... U+2069). Vulgar fractions
 * are bidi-neutral, so inside Hebrew text "1½" would render as "½1"; isolating
 * the number keeps whole and fraction in reading order without affecting the
 * surrounding RTL text.
 */
const ltr = text => `\u2066${text}\u2069`

export const fmtAmt = (amount, scale) => {
  const v = amount * scale
  if (v === 0) return ''
  if (v === Math.floor(v)) return String(v)
  const frac = v - Math.floor(v)
  const fracs = [
    [0.25, '¼'],
    [0.33, '⅓'],
    [0.5, '½'],
    [0.67, '⅔'],
    [0.75, '¾']
  ]
  for (const [f, s] of fracs)
    if (Math.abs(frac - f) < 0.05) return ltr((Math.floor(v) || '') + s)
  return v.toFixed(1)
}

/** @typedef {{ text: string, ingredient?: object, formattedAmount?: string }} StepTextSegment */

const indexCache = new WeakMap()

function ingredientIndex(ingredients) {
  let index = indexCache.get(ingredients)
  if (!index) {
    index = buildIngredientIndex(ingredients)
    indexCache.set(ingredients, index)
  }
  return index
}

const formatScaledAmount = (ingredient, scale) => {
  if (ingredient.amount === 0) return ingredient.unit || ''
  const a = fmtAmt(ingredient.amount, scale)
  return ingredient.unit ? `${a} ${ingredient.unit}` : a
}

/**
 * Split a step into plain text and ingredient mentions. A mention carries the
 * scaled amount to show after it; when the recipe lists the same ingredient
 * more than once (say butter for the dough and for the filling), all amounts
 * are shown ("100 גרם / 2 כפות").
 * @returns {StepTextSegment[]}
 */
export function annotateStep(stepText, ingredients, scale) {
  const { clean: text, ignored } = parseStepMarkup(stepText)
  const mentions = findMentions(text, ingredientIndex(ingredients), ignored)
  if (mentions.length === 0) return [{ text }]
  /** @type {StepTextSegment[]} */
  const segments = []
  let cursor = 0
  for (const { start, end, ingredients: group } of mentions) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start) })
    const amounts = [
      ...new Set(group.map(ing => formatScaledAmount(ing, scale)))
    ].filter(Boolean)
    segments.push({
      text: text.slice(start, end),
      ingredient: group[0],
      formattedAmount: amounts.join(' / ')
    })
    cursor = end
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) })
  return segments
}
