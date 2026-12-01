import {
  attach,
  detach,
  MODIFIER_WORDS,
  NUMBER_WORDS,
  PREFIXES,
  SHORT_WORD_UNSAFE_PREFIXES,
  STOP_WORDS,
  UNIT_KEYS,
  WEAK_WORDS,
  stripQuotes
} from './hebrewWords.js'

/**
 * Finds mentions of recipe ingredients inside a step.
 *
 * Ingredient lines are written one way ("3 בטטות מגוררות") and steps another
 * ("מוסיפים את הבטטות"), so matching works on whole words, tolerates the
 * attached prefixes (ה/ו/ב/ל/מ/ש…) and singular/plural, prefers the longest
 * phrase ("שמן זית" over "שמן"), and never guesses between different
 * ingredients.
 *
 * @typedef {'strong' | 'weak' | 'mod'} WordKind
 * @typedef {{ root: string, forms: Set<string>, kind: WordKind }} PhraseWord
 * @typedef {{ ingredient: object, words: PhraseWord[], key: string }} Phrase
 * @typedef {{ start: number, end: number, ingredients: object[] }} Mention
 */

/** Surface forms a word can take: plain, feminine / plural swaps. */
export function wordForms(word) {
  const forms = new Set([word])
  if (word.length < 4) return forms
  if (word.endsWith('ה')) {
    const stem = word.slice(0, -1)
    forms.add(attach(stem, 'ות'))
    forms.add(attach(stem, 'ים'))
  } else if (word.endsWith('ים') || word.endsWith('ות')) {
    const stem = word.slice(0, -2)
    for (const f of [
      detach(stem),
      attach(stem, 'ה'),
      attach(stem, 'ים'),
      attach(stem, 'ות'),
      attach(stem, 'ת')
    ])
      forms.add(f)
  } else if (!word.endsWith('ת')) {
    forms.add(attach(word, 'ים'))
    forms.add(attach(word, 'ות'))
  }
  return forms
}

/** @param {string} word @returns {WordKind | null} */
function classify(word) {
  if (word.length < 2 || /\d/.test(word)) return null
  if (STOP_WORDS.has(word) || UNIT_KEYS.has(word)) return null
  if (MODIFIER_WORDS.has(word)) return 'mod'
  if (WEAK_WORDS.has(word)) return 'weak'
  return 'strong'
}

/**
 * The phrases one ingredient name can be called: alternatives ("A או B", "A/B")
 * are separate phrases; text in parentheses and the list after a colon are
 * ignored (they describe the ingredient, they are not what steps call it).
 * @param {string} name
 * @returns {PhraseWord[][]}
 */
function phrasesFromName(name) {
  const label = stripQuotes(
    name
      .replace(/\([^)]*\)/g, ' ')
      .split(':')[0]
      // "סלרי בלי עלים", "שמן זית מעורב עם שמן קנולה": the tail is not the name
      .split(/\s+(?:בלי|ללא|עם)\s+/)[0]
  )
  return label
    .split(/\s+או\s+|\s*\/\s*/)
    .map(alt =>
      alt
        .split(/[\s,\-–]+/)
        .filter(Boolean)
        .map(w => (/^ו.{3,}$/.test(w) ? w.slice(1) : w))
        .flatMap(w => {
          const kind = classify(w)
          return kind ? [{ root: w, forms: wordForms(w), kind }] : []
        })
    )
    .filter(words => words.some(w => w.kind === 'strong'))
}

/**
 * An alias the recipe author wrote on purpose: every word counts, none is
 * filtered out as generic.
 * @param {string} alias
 * @returns {PhraseWord[] | null}
 */
function phraseFromAlias(alias) {
  const words = stripQuotes(alias)
    .split(/\s+/)
    .filter(w => w.length >= 2)
    .map(w => ({
      root: w,
      forms: wordForms(w),
      kind: /** @type {WordKind} */ ('strong')
    }))
  return words.length ? words : null
}

/**
 * @param {{ id: string, name: string, amount: number, unit: string, aliases?: string[], noAnnotate?: boolean }[]} ingredients
 * @returns {Phrase[]}
 */
export function buildIngredientIndex(ingredients) {
  /** @type {Phrase[]} */
  const phrases = []
  for (const ingredient of ingredients) {
    if (ingredient.noAnnotate) continue
    if (ingredient.amount === 0 && !ingredient.unit) continue
    const allPhrases = [
      ...phrasesFromName(ingredient.name),
      ...(ingredient.aliases ?? []).map(phraseFromAlias).filter(Boolean)
    ]
    for (const words of allPhrases) {
      const key = words
        .filter(w => w.kind !== 'mod')
        .map(w => w.root)
        .join(' ')
      phrases.push({ ingredient, words, key })
    }
  }
  return phrases
}

/** @param {string} text */
function tokenize(text) {
  const tokens = []
  const re = /[֐-׿"'׳״]+|[A-Za-z]+|\d+(?:[./]\d+)?/g
  let m
  while ((m = re.exec(text))) {
    const raw = m[0]
    const word = stripQuotes(raw)
    const bare = new Set()
    for (const p of PREFIXES) {
      const minBare = SHORT_WORD_UNSAFE_PREFIXES.has(p) ? 4 : 2
      if (word.startsWith(p) && word.length - p.length >= minBare)
        bare.add(word.slice(p.length))
    }
    tokens.push({
      start: m.index,
      end: m.index + raw.length,
      word,
      bare,
      isNumber: /^\d/.test(word) || NUMBER_WORDS[word] !== undefined
    })
  }
  return tokens
}

const tokenMatches = (token, word) => {
  for (const b of token.bare) if (word.forms.has(b)) return true
  return false
}

/**
 * Should the mention starting at token `i` get no amount? Yes when the step
 * already gives the quantity ("4 כפות מים", "2 עגבניות") or says to leave the
 * ingredient out ("ללא המלח").
 * @param {ReturnType<typeof tokenize>} tokens
 * @param {number} i index of the first token of the mention
 */
function skipAmountBefore(tokens, i) {
  if (
    tokens
      .slice(Math.max(0, i - 3), i)
      .some(t => t.word === 'ללא' || t.word === 'בלי')
  )
    return true
  const prev = tokens[i - 1]
  if (!prev) return false
  if (prev.isNumber) return true
  return UNIT_KEYS.has(prev.word) && Boolean(tokens[i - 2]?.isNumber)
}

/**
 * Candidate readings of the token at `i`: every phrase it can start or sit in,
 * extended left (down to `floor`) and right as far as the phrase continues.
 */
function candidatesAt(tokens, i, floor, phrases) {
  const found = []
  for (const phrase of phrases) {
    const { words } = phrase
    let best = null
    for (let p = 0; p < words.length; p++) {
      if (words[p].kind !== 'strong' || !tokenMatches(tokens[i], words[p]))
        continue
      let left = 0
      while (
        p - left - 1 >= 0 &&
        i - left - 1 >= floor &&
        tokenMatches(tokens[i - left - 1], words[p - left - 1])
      )
        left++
      let right = 0
      while (
        p + right + 1 < words.length &&
        i + right + 1 < tokens.length &&
        tokenMatches(tokens[i + right + 1], words[p + right + 1])
      )
        right++
      const run = left + right + 1
      if (!best || run > best.run) best = { phrase, run, left, right }
    }
    if (best) found.push(best)
  }
  return found
}

/**
 * How many different ingredients the candidates stand for. Phrases of one
 * ingredient (its name and its aliases) count once, and so do ingredients
 * listed twice under the same name (butter for the dough and the filling).
 */
function countIngredientGroups(candidates) {
  /** @type {{ keys: Set<string>, ingredients: Set<object> }[]} */
  const groups = []
  for (const { phrase } of candidates) {
    const hit = groups.find(
      g => g.keys.has(phrase.key) || g.ingredients.has(phrase.ingredient)
    )
    if (hit) {
      hit.keys.add(phrase.key)
      hit.ingredients.add(phrase.ingredient)
    } else {
      groups.push({
        keys: new Set([phrase.key]),
        ingredients: new Set([phrase.ingredient])
      })
    }
  }
  return groups.length
}

/**
 * Step markup written by the recipe author: `{מים}` means "show these words
 * as they are, never put an amount after them". The braces are removed.
 * @param {string} text
 * @returns {{ clean: string, ignored: { start: number, end: number }[] }}
 */
export function parseStepMarkup(text) {
  let clean = ''
  const ignored = []
  let last = 0
  for (const m of text.matchAll(/\{([^{}]*)\}/g)) {
    clean += text.slice(last, m.index)
    const start = clean.length
    clean += m[1]
    ignored.push({ start, end: clean.length })
    last = m.index + m[0].length
  }
  clean += text.slice(last)
  return { clean, ignored }
}

/**
 * @param {string} text step text with the markup already removed
 * @param {Phrase[]} phrases
 * @param {{ start: number, end: number }[]} [ignored]
 * @returns {Mention[]}
 */
export function findMentions(text, phrases, ignored = []) {
  if (phrases.length === 0) return []
  const tokens = tokenize(text)
  const isIgnored = t => ignored.some(r => t.start < r.end && t.end > r.start)
  /** @type {Mention[]} */
  const mentions = []
  const seen = new Set()
  let floor = 0
  let i = 0
  while (i < tokens.length) {
    const found = candidatesAt(tokens, i, floor, phrases)
    if (found.length === 0) {
      i++
      continue
    }
    const top = Math.max(...found.map(f => f.run))
    const best = found.filter(f => f.run === top)
    // Different ingredients tie → unclear which one is meant, so say nothing.
    if (countIngredientGroups(best) > 1) {
      i++
      continue
    }
    const { left, right } = best[0]
    const first = i - left
    const last = i + right
    const ingredients = [...new Set(best.map(b => b.phrase.ingredient))]
    const ids = [
      ...best.map(b => `key:${b.phrase.key}`),
      ...ingredients.map(ing => `ing:${ing.id}`)
    ]
    const wasIgnored = tokens.slice(first, last + 1).some(isIgnored)
    if (
      !wasIgnored &&
      !ids.some(id => seen.has(id)) &&
      !skipAmountBefore(tokens, first)
    ) {
      for (const id of ids) seen.add(id)
      mentions.push({
        start: tokens[first].start,
        end: tokens[last].end,
        ingredients
      })
    }
    floor = last + 1
    i = last + 1
  }
  return mentions
}
