import {
  buildIngredientIndex,
  findMentions,
  parseStepMarkup,
  sectionLabel,
  textMentionsWord
} from './ingredientMatcher.js'

/**
 * Works out which ingredient group each step is about, so that an ingredient
 * listed in two groups (butter for the dough and for the filling) shows the
 * right amount. Only recipes with several ingredient groups are touched.
 *
 * For every step, in order:
 * 1. The step names a group ("מכינים את המלית") → that group.
 * 2. Otherwise the other ingredients it mentions vote: "הקמח, החלמון" only
 *    exist in the dough group → dough.
 * 3. Otherwise it continues the previous step's group.
 *
 * @template {{ steps: { text: string, section?: string }[] }} S
 * @param {S[]} sections instruction sections of the recipe
 * @param {{ section?: string }[]} ingredients
 * @returns {S[]}
 */
export function assignStepSections(sections, ingredients) {
  const titles = [...new Set(ingredients.map(i => i.section).filter(Boolean))]
  if (titles.length < 2) return sections

  const phrases = buildIngredientIndex(ingredients)
  let previous

  return sections.map(sec => ({
    ...sec,
    steps: sec.steps.map(step => {
      const found = sectionOfStep(step.text, titles, phrases) ?? previous
      previous = found
      return found ? { ...step, section: found } : step
    })
  }))
}

/**
 * @param {string} stepText
 * @param {string[]} titles
 * @param {ReturnType<typeof buildIngredientIndex>} phrases
 * @returns {string | undefined}
 */
function sectionOfStep(stepText, titles, phrases) {
  const { clean, ignored } = parseStepMarkup(stepText)

  const named = titles.filter(title =>
    sectionLabel(title)
      .split(/\s+/)
      .some(word => textMentionsWord(clean, word))
  )
  if (named.length === 1) return named[0]

  /** @type {Map<string, number>} */
  const votes = new Map()
  for (const { ingredients: group } of findMentions(clean, phrases, ignored)) {
    const sections = new Set(group.map(g => g.section).filter(Boolean))
    if (sections.size !== 1) continue // listed in several groups: no evidence
    const [only] = sections
    votes.set(only, (votes.get(only) ?? 0) + 1)
  }
  const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1])
  if (ranked.length > 0 && (ranked.length === 1 || ranked[0][1] > ranked[1][1]))
    return ranked[0][0]
  return undefined
}
