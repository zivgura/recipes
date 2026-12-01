import {
  NUMBER_WORDS,
  QUALITATIVE_UNITS,
  UNICODE_FRACTIONS,
  UNIT_KEYS,
  stripQuotes
} from './hebrewWords.js'

/**
 * @typedef {{ id: string, name: string, amount: number, unit: string, aliases?: string[], noAnnotate?: boolean }} ParsedIngredient
 *
 * Conventions (same as before, now applied consistently):
 * - `amount: 0` means "no quantity written" (nothing is invented).
 * - `unit` holds the measure word as written ("כפות", "ק״ג"), or a
 *   qualitative one ("קורט", "חופן") together with `amount: 0`.
 */

const FRACTION_CHARS = Object.keys(UNICODE_FRACTIONS).join('')

const isUnit = word => UNIT_KEYS.has(stripQuotes(word))

/**
 * Value of one numeric token, or null when the token is not a number.
 * Handles 2, 2.5, 1/4, "12/3" (Word glued 1 and 2/3 together), 1½, ⅔ and 4-5.
 * @param {string} token
 * @returns {{ value: number, range?: string } | null}
 */
function numberFromToken(token) {
  if (/^\d+(\.\d+)?$/.test(token)) return { value: parseFloat(token) }

  const range = token.match(/^(\d+(?:\.\d+)?)[-–](\d+(?:\.\d+)?)$/)
  if (range) return { value: parseFloat(range[1]), range: token }

  // "12/3" → 1 + 2/3: a two-digit numerator whose last digit is smaller than
  // the denominator is a mixed number, not twelve thirds.
  const glued = token.match(/^(\d)(\d)\/(\d)$/)
  if (glued) {
    const [, whole, num, den] = glued
    if (Number(num) >= 1 && Number(num) < Number(den))
      return { value: Number(whole) + Number(num) / Number(den) }
  }

  const frac = token.match(/^(\d+)\/(\d+)$/)
  if (frac) {
    const den = Number(frac[2])
    return { value: den === 0 ? 0 : Number(frac[1]) / den }
  }

  const mixed = token.match(new RegExp(`^(\\d+)([${FRACTION_CHARS}])$`))
  if (mixed) return { value: Number(mixed[1]) + UNICODE_FRACTIONS[mixed[2]] }

  if (token.length === 1 && UNICODE_FRACTIONS[token] !== undefined)
    return { value: UNICODE_FRACTIONS[token] }

  return null
}

/**
 * Split "1ק״ג" into ["1", "ק״ג"] when a number is glued to a unit.
 * @param {string[]} tokens
 */
function splitGluedUnit(tokens) {
  const m = tokens[0].match(/^(\d+(?:\.\d+)?)(\D.*)$/)
  if (m && isUnit(m[2])) return [m[1], m[2], ...tokens.slice(1)]
  return tokens
}

/**
 * Read "<quantity> <unit>" from the start of a line.
 * @param {string} line
 * @returns {{ amount: number, unit: string, rest: string, range?: string }}
 */
export function readQuantity(line) {
  let tokens = line.trim().split(/\s+/)
  tokens = splitGluedUnit(tokens)

  let amount = null
  let range
  let used = 0

  const first = numberFromToken(tokens[0])
  if (first) {
    amount = first.value
    range = first.range
    used = 1
    // "1 1/2" or "1 ½"
    if (Number.isInteger(amount) && tokens[1]) {
      const extra = numberFromToken(tokens[1])
      if (extra && !extra.range && extra.value < 1) {
        amount += extra.value
        used = 2
      }
    }
  } else if (NUMBER_WORDS[tokens[0]] !== undefined) {
    amount = NUMBER_WORDS[tokens[0]]
    used = 1
  }

  let unit = ''
  const next = tokens[used]
  if (next !== undefined && isUnit(next)) {
    unit = next
    used += 1
    if (amount === null) amount = 1 // "כוס עדשים" → 1 כוס
  } else if (amount === null && QUALITATIVE_UNITS.has(tokens[0])) {
    return { amount: 0, unit: tokens[0], rest: tokens.slice(1).join(' ') }
  }

  if (amount === null) return { amount: 0, unit: '', rest: line.trim() }

  // "כף וחצי", "צנצנת וחצי"
  if (unit && tokens[used] === 'וחצי') {
    amount += 0.5
    used += 1
  }

  return { amount, unit, rest: tokens.slice(used).join(' '), range }
}

/**
 * A line like "למשחת התבלינים:" that titles the ingredients under it.
 * @param {string} line
 */
export function isIngredientSubHeader(line) {
  const t = line.trim()
  return /:\s*$/.test(t) && !/^[\d½⅓⅔¼¾⅛]/.test(t) && t.length <= 60
}

const MATCH_TAG = /\(\s*=\s*([^)]*)\)/

/**
 * Optional instructions for the step matcher, written by the recipe author
 * inside the ingredient line:
 *   "2 ביצים (=ביצה, ביצי)"  → steps may also call it ביצה / ביצי
 *   "קורט מלח (=-)"          → never show this ingredient's amount in steps
 * @param {string} raw
 * @returns {{ text: string, aliases?: string[], noAnnotate?: boolean }}
 */
export function extractMatchTag(raw) {
  const m = raw.match(MATCH_TAG)
  if (!m) return { text: raw }
  const text = raw.replace(MATCH_TAG, ' ').replace(/\s+/g, ' ').trim()
  const body = m[1].trim()
  if (body === '-') return { text, noAnnotate: true }
  const aliases = body
    .split(/[,،]/)
    .map(a => a.trim())
    .filter(Boolean)
  return aliases.length ? { text, aliases } : { text }
}

/**
 * @param {string} line
 * @param {number} index
 * @returns {ParsedIngredient | null}
 */
export function parseIngredientLine(line, index) {
  const { text: raw, aliases, noAnnotate } = extractMatchTag(line.trim())
  if (!raw) return null
  const id = `i${index}`
  const tags = {
    ...(aliases ? { aliases } : {}),
    ...(noAnnotate ? { noAnnotate } : {})
  }

  const { amount, unit, rest, range } = readQuantity(raw)
  if (!rest) return { id, name: raw, amount, unit: '', ...tags }

  const name = range ? `${rest} (${range})` : rest
  return { id, name, amount, unit, ...tags }
}

/**
 * "מלח ופלפל" and "מלח, פלפל, סוכר" with no quantity are several ingredients.
 * @param {ParsedIngredient} ing
 * @returns {string[]}
 */
function splitCompoundName(ing) {
  if (ing.amount !== 0 || ing.unit) return [ing.name]
  if (ing.aliases || ing.noAnnotate) return [ing.name]
  if (/[:()]/.test(ing.name)) return [ing.name]

  const parts = ing.name
    .split(/\s*,\s*/)
    .map(s => s.trim())
    .filter(Boolean)
  return parts.flatMap(part => {
    // "מלח ופלפל" → two; "ובטטה" (last item of a list) → "בטטה"
    const pair = part.match(/^(\S+)\s+ו(\S{3,})$/)
    if (pair) return [pair[1], pair[2]]
    return [/^ו\S{3,}$/.test(part) && parts.length > 1 ? part.slice(1) : part]
  })
}

/**
 * @param {string[]} lines
 * @param {number} [startIndex]
 * @returns {ParsedIngredient[]}
 */
export function parseIngredientLines(lines, startIndex = 0) {
  /** @type {ParsedIngredient[]} */
  const out = []
  let idx = startIndex
  for (const line of lines) {
    if (!line) continue
    const ing = parseIngredientLine(line, idx)
    if (!ing) continue
    for (const name of splitCompoundName(ing)) {
      out.push({ ...ing, id: `i${idx}`, name })
      idx += 1
    }
  }
  return out
}
