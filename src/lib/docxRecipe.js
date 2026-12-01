import { RecipeSchema } from '../schemas/recipeSchema.js'

/**
 * Turn a .docx file from Drive into the app’s recipe shape (one document = one recipe).
 *
 * Expected layout (see `src/data/recipeTemplate.txt`):
 * - First line: recipe title (also used as title; filename is fallback).
 * - Optional rows between title and **המרכיבים** (each line starts with a known prefix):
 *   **הערה:**, **קטגוריה:** (comma-separated list), **דרגת קושי:**, **מנות:** (see `parseRecipeMetadataLines`).
 *   Avoid a standalone line that is exactly **אופן ההכנה** here — it is treated as the instructions
 *   header; the real header used for parsing is the first **אופן ההכנה** *after* **המרכיבים**.
 * - Block under **המרכיבים / מרכיבים / מצרכי…** (header line): ingredient lines until **אופן ההכנה**.
 *   Additional lines that look like ingredient headers (same detection) start a new subsection.
 * - Block under **אופן ההכנה**: **blank lines** separate sections. Each non-empty block (one or
 *   more consecutive lines) becomes one section with a single step; optional leading `1.` / `2.`
 *   on a line is stripped from the text.
 */
export async function recipeFromDocxArrayBuffer(fileId, fileName, arrayBuffer) {
  // Loaded on demand: mammoth is the bulk of the bundle and is only needed
  // once recipes are fetched from Drive.
  const { default: mammoth } = await import('mammoth')
  const { value } = await mammoth.extractRawText({ arrayBuffer })
  const text = (value || '').trim()
  const fallbackTitle = displayTitleFromFileName(fileName)
  const parsed = parseRecipeBody(text, fallbackTitle)
  const recipe = {
    id: fileId,
    title: parsed.title,
    note: parsed.note,
    category: parsed.categories[0] ?? 'כללי',
    categories: parsed.categories,
    difficulty: parsed.difficulty,
    tags: [],
    emoji: '📄',
    cookTime: '—',
    servings: parsed.servings,
    ingredients: parsed.ingredients,
    sections: parsed.sections,
    ...(parsed.ingredientSections
      ? { ingredientSections: parsed.ingredientSections }
      : {})
  }
  return RecipeSchema.parse(recipe)
}

function displayTitleFromFileName(fileName) {
  const base = (fileName || '').replace(/\.docx$/i, '').trim()
  return base || 'מתכון'
}

/** @param {string} line */
function normalizeHeaderKey(line) {
  return line.trim().replace(/\s+/g, ' ').replace(/:+$/, '').replace(/^:+/, '')
}

/** @param {string} line */
function isIngredientsHeader(line) {
  const k = normalizeHeaderKey(line)
  return k.includes('מרכיבי') || k.includes('מצרכי')
}

/** @param {string} line */
function normalizeIngredientSectionTitle(line) {
  return line
    .replace(/\*+/g, '')
    .trim()
    .replace(/:+\s*$/, '')
    .replace(/\s+/g, ' ')
}

/** @param {string} line */
function isInstructionsHeader(line) {
  const k = normalizeHeaderKey(line)
  return k.includes('אופן') || k.includes('הכנה')
}

/** @param {string} s */
function normTitle(s) {
  return s.trim().replace(/\s+/g, ' ')
}

const META_PREFIX = {
  note: 'הערה:',
  category: 'קטגוריה:',
  difficulty: 'דרגת קושי:',
  servings: 'מנות:'
}

/**
 * Lines between the recipe title and **המרכיבים** (or **אופן ההכנה** when there is no ingredients block).
 * Only lines starting with a known prefix are consumed; other lines are ignored.
 * @param {string[]} linesAfterTitle
 * @returns {{ note: string, categories: string[], difficulty: string, servings: number | null }}
 */
function splitCategoriesFromComma(value) {
  const parts = value
    .split(',')
    .map(s => normTitle(s))
    .filter(Boolean)
  const seen = new Set()
  return (parts.length ? parts : ['כללי']).filter(c =>
    seen.has(c) ? false : (seen.add(c), true)
  )
}

function parseRecipeMetadataLines(linesAfterTitle) {
  /** @type {string[]} */
  const noteParts = []
  /** @type {string[]} */
  let categories = ['כללי']
  let difficulty = ''
  /** @type {number | null} */
  let servings = null

  for (const raw of linesAfterTitle) {
    if (!raw || !String(raw).trim()) continue
    const line = String(raw).trim()
    if (line.startsWith(META_PREFIX.note)) {
      noteParts.push(line.slice(META_PREFIX.note.length).trim())
    } else if (line.startsWith(META_PREFIX.category)) {
      const v = line.slice(META_PREFIX.category.length).trim()
      if (v) categories = splitCategoriesFromComma(v)
    } else if (line.startsWith(META_PREFIX.difficulty)) {
      difficulty = normTitle(line.slice(META_PREFIX.difficulty.length).trim())
    } else if (line.startsWith(META_PREFIX.servings)) {
      const v = line.slice(META_PREFIX.servings.length).trim()
      const n = parseInt(v, 10)
      if (!Number.isNaN(n) && n >= 1) servings = n
    }
  }

  const note = noteParts.filter(Boolean).join(' ').trim()
  return { note, categories, difficulty, servings }
}

function defaultMetadata() {
  return { note: '', categories: ['כללי'], difficulty: '', servings: null }
}

/**
 * @param {string} text
 * @param {string} fallbackTitle
 */
function parseRecipeBody(text, fallbackTitle) {
  const lines = text.split(/\r?\n/).map(l => l.trim())

  const ingIdx = lines.findIndex(l => l && isIngredientsHeader(l))
  /** First «אופן ההכנה» in the file (for docs with no ingredients block). */
  const prepIdxFirst = lines.findIndex(l => l && isInstructionsHeader(l))
  /**
   * Instructions header must come *after* «המרכיבים». Otherwise a line like «אופן ההכנה»
   * inside הערה/metadata (before ingredients) would win and break the ingredient slice.
   */
  const prepIdx =
    ingIdx >= 0
      ? lines.findIndex((l, i) => i > ingIdx && l && isInstructionsHeader(l))
      : prepIdxFirst

  if (ingIdx >= 0 && prepIdx > ingIdx) {
    const titleLines = lines.slice(0, ingIdx).filter(Boolean)
    const title = titleLines[0] ? normTitle(titleLines[0]) : fallbackTitle
    const meta = parseRecipeMetadataLines(titleLines.slice(1))
    const ingLines = lines.slice(ingIdx + 1, prepIdx)
    const stepLines = lines.slice(prepIdx + 1)
    const parsedIng = parseIngredientsRegion(lines[ingIdx], ingLines)
    let sections = parseInstructionSections(stepLines)
    sections = dropDuplicateTitleInFirstSection(sections, title)
    return {
      title,
      ingredients: parsedIng.ingredients,
      sections,
      ...meta,
      ...(parsedIng.ingredientSections
        ? { ingredientSections: parsedIng.ingredientSections }
        : {})
    }
  }

  if (ingIdx < 0 && prepIdxFirst >= 0) {
    const titleLines = lines.slice(0, prepIdxFirst).filter(Boolean)
    const title = titleLines[0] ? normTitle(titleLines[0]) : fallbackTitle
    const meta = parseRecipeMetadataLines(titleLines.slice(1))
    const stepLines = lines.slice(prepIdxFirst + 1)
    let sections = parseInstructionSections(stepLines)
    sections = dropDuplicateTitleInFirstSection(sections, title)
    return { title, ingredients: [], sections, ...meta }
  }

  if (ingIdx >= 0 && prepIdx === -1) {
    const titleLines = lines.slice(0, ingIdx).filter(Boolean)
    const title = titleLines[0] ? normTitle(titleLines[0]) : fallbackTitle
    const meta = parseRecipeMetadataLines(titleLines.slice(1))
    const ingLines = lines.slice(ingIdx + 1)
    const parsedIng = parseIngredientsRegion(lines[ingIdx], ingLines)
    return {
      title,
      ingredients: parsedIng.ingredients,
      ...(parsedIng.ingredientSections
        ? { ingredientSections: parsedIng.ingredientSections }
        : {}),
      sections: [
        {
          title: 'הכנה',
          steps: [
            {
              id: 's0-0',
              text: '(אין שלבי הכנה — הוסיפו מקטע «אופן ההכנה» במסמך)',
              timer: null,
              warning: null
            }
          ]
        }
      ],
      ...meta
    }
  }

  return parseFallbackBody(lines, fallbackTitle)
}

/**
 * When template headers are missing: first line → title, rest → steps (legacy behavior).
 * @param {string[]} lines
 * @param {string} fallbackTitle
 */
function parseFallbackBody(lines, fallbackTitle) {
  const nonEmpty = lines.filter(Boolean)
  const title = nonEmpty[0] ? normTitle(nonEmpty[0]) : fallbackTitle
  const rest = nonEmpty.slice(1)
  let steps = paragraphChunksToSteps(rest.join('\n'), 0)
  const sections = dropDuplicateTitleInFirstSection(
    [{ title: 'הכנה', steps }],
    title
  )
  return { title, ingredients: [], sections, ...defaultMetadata() }
}

/**
 * @param {{ title: string, steps: { id: string, text: string, timer: null, warning: null }[] }[]} sections
 * @param {string} title
 */
function dropDuplicateTitleInFirstSection(sections, title) {
  if (sections.length === 0) return sections
  const [first, ...rest] = sections
  const steps = first.steps
  if (steps.length === 0) return sections
  const t = normTitle(title)
  const firstStep = normTitle(steps[0].text)
  if (firstStep === t) {
    return [{ ...first, steps: steps.slice(1) }, ...rest]
  }
  return sections
}

/** @param {string} block @param {number} sectionIdx */
function paragraphChunksToSteps(block, sectionIdx) {
  if (!block.trim()) {
    return [
      {
        id: `s${sectionIdx}-0`,
        text: '(המסמך ריק)',
        timer: null,
        warning: null
      }
    ]
  }
  let chunks = block
    .split(/\n\s*\n/)
    .map(s => s.trim())
    .filter(Boolean)
  if (chunks.length === 1 && chunks[0].includes('\n')) {
    chunks = chunks[0]
      .split(/\n/)
      .map(s => s.trim())
      .filter(Boolean)
  }
  return chunks.map((paragraph, i) => ({
    id: `s${sectionIdx}-${i}`,
    text: paragraph.replace(/\n/g, ' '),
    timer: null,
    warning: null
  }))
}

function isBlankLine(line) {
  return !line || !String(line).trim()
}

/**
 * Groups of consecutive non-empty lines; one or more blank lines separate groups.
 * @param {string[]} lines
 * @returns {string[][]}
 */
function splitIntoBlankLineBlocks(lines) {
  /** @type {string[][]} */
  const blocks = []
  /** @type {string[]} */
  let current = []
  for (const line of lines) {
    if (isBlankLine(line)) {
      if (current.length) {
        blocks.push(current)
        current = []
      }
    } else {
      current.push(line.trim())
    }
  }
  if (current.length) blocks.push(current)
  return blocks
}

/** Strip Word-style list prefix from the start of a paragraph (optional). */
function stripLeadingStepNumber(text) {
  return text.replace(/^\s*\d+[.)]\s+/, '').trim()
}

/**
 * Split אופן ההכנה into sections: **blank lines** delimit blocks; each block is one section with
 * one step (lines in the same block are joined with spaces).
 * @param {string[]} lines
 */
function parseInstructionSections(lines) {
  const blocks = splitIntoBlankLineBlocks(lines)
  if (blocks.length === 0) {
    return [
      {
        title: 'הכנה',
        steps: [
          { id: 's0-0', text: '(אין שלבי הכנה)', timer: null, warning: null }
        ]
      }
    ]
  }

  return blocks.map((blockLines, i) => {
    const raw = blockLines.join(' ').replace(/\s+/g, ' ').trim()
    const text = stripLeadingStepNumber(raw)
    const sectionTitle = blocks.length === 1 ? 'הכנה' : ''
    return {
      title: sectionTitle,
      steps: [
        {
          id: `s${i}-0`,
          text: text || '(ריק)',
          timer: null,
          warning: null
        }
      ]
    }
  })
}

/**
 * Split the ingredients block on repeated headers (מרכיבים / מצרכי…).
 * @param {string} firstHeaderLine
 * @param {string[]} rawLines
 * @returns {{ ingredients: { id: string, name: string, amount: number, unit: string }[], ingredientSections?: { title: string, ingredients: { id: string, name: string, amount: number, unit: string }[] }[] }}
 */
function parseIngredientsRegion(firstHeaderLine, rawLines) {
  const lines = rawLines.map(l => String(l).trim()).filter(l => l)
  /** @type {{ title: string, lines: string[] }[]} */
  const segments = []
  let currentTitle = normalizeIngredientSectionTitle(firstHeaderLine)
  /** @type {string[]} */
  let currentLines = []

  for (const line of lines) {
    if (isIngredientsHeader(line)) {
      if (currentLines.length > 0 || segments.length > 0) {
        segments.push({ title: currentTitle, lines: currentLines })
        currentLines = []
      }
      currentTitle = normalizeIngredientSectionTitle(line)
    } else {
      currentLines.push(line)
    }
  }
  segments.push({ title: currentTitle, lines: currentLines })

  let idx = 0
  /** @type {{ title: string, ingredients: { id: string, name: string, amount: number, unit: string }[] }[]} */
  const ingredientSections = segments.map(seg => {
    const ingredients = parseIngredientLines(seg.lines, idx)
    idx += ingredients.length
    return { title: seg.title, ingredients }
  })
  const ingredients = ingredientSections.flatMap(s => s.ingredients)
  if (ingredientSections.length > 1) {
    return { ingredients, ingredientSections }
  }
  return { ingredients }
}

/**
 * @param {string[]} lines
 * @param {number} [startIndex]
 */
function parseIngredientLines(lines, startIndex = 0) {
  /** @type {{ id: string, name: string, amount: number, unit: string }[]} */
  const out = []
  let idx = startIndex
  for (const line of lines) {
    if (!line) continue
    const ing = parseIngredientLine(line, idx)
    if (ing) {
      out.push(ing)
      idx += 1
    }
  }
  return out
}

/** Common Hebrew measure words after a leading number */
const MEASURE_WORDS = new Set([
  'כוס',
  'כוסות',
  'כפות',
  'כף',
  'כפית',
  'כפיות',
  'גרם',
  'ק״ג',
  'ק"ג',
  'מ"ל',
  'ליטר',
  'מיליליטר',
  'מל'
])

/**
 * @param {string} line
 * @param {number} index
 */
function parseIngredientLine(line, index) {
  const raw = line.trim()
  if (!raw) return null

  const id = `i${index}`

  const tryAmount = (amount, rest) => {
    const trimmed = rest.trim()
    const parts = trimmed.split(/\s+/).filter(Boolean)
    if (parts.length === 0) {
      return { id, name: raw, amount, unit: '' }
    }
    const [w0, ...restWords] = parts
    if (MEASURE_WORDS.has(w0)) {
      if (restWords.length) {
        return { id, name: restWords.join(' '), amount, unit: w0 }
      }
      return { id, name: raw, amount, unit: '' }
    }
    return { id, name: trimmed, amount, unit: '' }
  }

  const frac = raw.match(/^(\d+\/\d+)\s+(.+)$/)
  if (frac) {
    const amount = parseFractionToken(frac[1])
    return tryAmount(amount, frac[2])
  }

  const dec = raw.match(/^(\d+\.\d+)\s+(.+)$/)
  if (dec) {
    const amount = parseFloat(dec[1])
    return tryAmount(amount, dec[2])
  }

  const whole = raw.match(/^(\d+)\s+(.+)$/)
  if (whole) {
    const amount = parseInt(whole[1], 10)
    return tryAmount(amount, whole[2])
  }

  return { id, name: raw, amount: 1, unit: '' }
}

/** @param {string} s e.g. "1/4" */
function parseFractionToken(s) {
  const m = s.match(/^(\d+)\s*\/\s*(\d+)$/)
  if (!m) return 0
  const a = parseInt(m[1], 10)
  const b = parseInt(m[2], 10)
  return b === 0 ? 0 : a / b
}
