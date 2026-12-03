import {
  buildIngredientIndex,
  findMentions,
  parseStepMarkup,
  sectionLabel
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
 * scaled amount to show after it. When the recipe lists the same ingredient
 * more than once, the right one is picked from the step's ingredient group (or
 * the author's `@…` marker); if that is still unclear, every amount is shown
 * with its group name: "(בצק: 100 גרם · מלית: 2 כפות)".
 * @param {string} stepText
 * @param {object[]} ingredients
 * @param {number} scale
 * @param {string} [section] the ingredient group the step works on
 * @returns {StepTextSegment[]}
 */
/**
 * Start a new line after every sentence-ending dot, so long steps are easier to scan.
 * Dots inside numbers ("1.5") or not followed by a space are left alone.
 * @param {string} text
 */
export const breakSentences = text => text.replace(/\.[ \t]+(?=\S)/g, '.\n')

export function annotateStep(stepText, ingredients, scale, section) {
  const { clean: text, ignored, hints } = parseStepMarkup(stepText)
  const mentions = findMentions(text, ingredientIndex(ingredients), ignored, {
    section,
    hints
  })
  /** @type {StepTextSegment[]} */
  const segments = []
  let cursor = 0
  for (const { start, end, ingredients: group, labelled } of mentions) {
    const formattedAmount = formatMention(group, labelled, scale)
    if (!formattedAmount) continue // nothing to show: leave it as plain text
    if (start > cursor) segments.push({ text: text.slice(cursor, start) })
    segments.push({
      text: text.slice(start, end),
      ingredient: group[0],
      formattedAmount
    })
    cursor = end
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) })
  return segments.length > 0 ? segments : [{ text }]
}

function formatMention(group, labelled, scale) {
  const unique = list =>
    [...new Set(list.map(ing => formatScaledAmount(ing, scale)))].filter(
      Boolean
    )
  if (!labelled) return unique(group).join(' / ')

  const titles = [...new Set(group.map(ing => ing.section))]
  return titles
    .map(title => {
      const amounts = unique(group.filter(ing => ing.section === title))
      if (amounts.length === 0) return ''
      const label = title ? sectionLabel(title) : ''
      return label ? `${label}: ${amounts.join(' / ')}` : amounts.join(' / ')
    })
    .filter(Boolean)
    .join(' · ')
}
