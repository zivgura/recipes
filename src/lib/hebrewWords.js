/**
 * Small Hebrew word lists shared by the ingredient-line parser and the step matcher.
 * Everything here is data: extend the lists, no logic to change.
 */

/** Strip geresh / gershayim / quotes so ק"ג, ק״ג and קג compare equal. */
export const stripQuotes = word => word.replace(/["'״׳”“’‘]/g, '')

/** Units that follow a quantity (keys are written without quotes). */
export const UNIT_KEYS = new Set([
  'כוס',
  'כוסות',
  'כף',
  'כפות',
  'כפית',
  'כפיות',
  'גרם',
  'קג',
  'קילו',
  'ליטר',
  'מל',
  'מיליליטר',
  'צנצנת',
  'קופסה',
  'קופסת',
  'חבילה',
  'שקית',
  'חופנים'
])

/** "A bit of" words: they carry a unit-like label but no number. */
export const QUALITATIVE_UNITS = new Set([
  'קורט',
  'מעט',
  'קצת',
  'חופן',
  'נגיעה'
])

/** Number words that can start an ingredient line. */
export const NUMBER_WORDS = {
  חצי: 0.5,
  רבע: 0.25,
  שליש: 1 / 3,
  אחד: 1,
  אחת: 1,
  שני: 2,
  שתי: 2,
  שלוש: 3,
  שלושה: 3,
  ארבע: 4,
  ארבעה: 4,
  חמש: 5,
  חמישה: 5,
  שש: 6,
  שישה: 6,
  שבע: 7,
  שמונה: 8,
  תשע: 9,
  עשר: 10
}

export const UNICODE_FRACTIONS = {
  '½': 0.5,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 0.25,
  '¾': 0.75,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875
}

/**
 * Prefixes made of the "that" letter only attach safely to longer words:
 * "ושמים" is the verb "and (they) put", not "and that water".
 */
export const SHORT_WORD_UNSAFE_PREFIXES = new Set(['ש', 'וש', 'כש'])

/** Letters that attach to the front of a Hebrew word (the, and, in, to, from, that…). */
export const PREFIXES = [
  '',
  'ו',
  'ה',
  'וה',
  'ב',
  'וב',
  'בה',
  'ל',
  'ול',
  'לה',
  'מ',
  'ומ',
  'מה',
  'ש',
  'שה',
  'וש',
  'כש',
  'כשה',
  'וכש',
  'וכשה',
  'כ'
]

const FINAL_TO_REGULAR = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const REGULAR_TO_FINAL = { כ: 'ך', מ: 'ם', נ: 'ן', פ: 'ף', צ: 'ץ' }

/** Attach a suffix, turning a final letter into its regular form (קלוף + ות → קלופות). */
export const attach = (stem, suffix) => {
  const last = stem.at(-1)
  return `${stem.slice(0, -1)}${FINAL_TO_REGULAR[last] ?? last}${suffix}`
}

/** A stem cut off a suffixed word, with its last letter restored to the final form (לימונ → לימון). */
export const detach = stem => {
  const last = stem.at(-1)
  return `${stem.slice(0, -1)}${REGULAR_TO_FINAL[last] ?? last}`
}

/** Add the feminine / plural forms of masculine-singular descriptors. */
const expand = bases =>
  bases.flatMap(b => [
    b,
    attach(b, 'ה'),
    attach(b, 'ים'),
    attach(b, 'ות'),
    attach(b, 'ת')
  ])

/**
 * Words dropped from an ingredient name before matching: preparation
 * descriptors, quantities, and function words. They never take part in a match.
 */
export const STOP_WORDS = new Set([
  ...expand([
    'קלוף',
    'מגורר',
    'מגורד',
    'קצוץ',
    'כתוש',
    'חתוך',
    'טחון',
    'פרוס',
    'חצוי',
    'מבושל',
    'מעורב',
    'מרוכך',
    'מרוסק',
    'מומס',
    'קפוא',
    'שטוף',
    'מיובש',
    'מעושן',
    'קלוי',
    'גרוס',
    'טרוף',
    'מגולגל',
    'מקולף',
    'שטוח',
    'מסונן',
    'נקי',
    'שלם',
    'גדול',
    'קטן',
    'בינוני',
    'דק',
    'מוכן',
    'חם',
    'קר',
    'חמים',
    'רותח',
    'רך',
    'קשה',
    'ממולא'
  ]),
  'או',
  'עם',
  'בלי',
  'ללא',
  'של',
  'את',
  'לא',
  'על',
  'לפי',
  'הטעם',
  'לטעם',
  'לקישוט',
  'לציפוי',
  'להגשה',
  'לריפוד',
  'לטיגון',
  'לסנן',
  'האידוי',
  'בטמפרטורת',
  'החדר',
  'הסיר',
  'תחתית',
  'תערובת',
  // "the spices" is a catch-all like "the rest": it never gets one amount
  'תבלין',
  'תבלינים',
  'תבליני',
  'נתחי',
  'נתח',
  'צנצנת',
  'קופסת',
  'שימורי',
  'כל',
  'אפשר',
  'רשות',
  'קורט',
  'מעט',
  'קצת',
  'חופן',
  'חצי',
  'רבע',
  'שליש',
  'כף',
  'כפות',
  'כפית',
  'כפיות',
  'כוס',
  'כוסות',
  'גרם',
  'ליטר'
])

/**
 * Words that describe an ingredient (colour, taste, size) but are not the
 * ingredient itself. They count towards a phrase match ("עדשים שחורות" vs
 * "עדשים כתומות") but can never trigger a match on their own.
 */
export const MODIFIER_WORDS = new Set([
  ...expand([
    'אדום',
    'ירוק',
    'שחור',
    'לבן',
    'חום',
    'כתום',
    'צהוב',
    'סגול',
    'כחול',
    'חריף',
    'מתוק',
    'חמוץ',
    'מר',
    'גס',
    'טרי',
    'מלוח',
    'מלא',
    'עבה',
    'בהיר',
    'כהה'
  ]),
  'ים'
])

/**
 * Generic nouns that name a form or a part ("sauce", "leaf", "paste",
 * "filling") rather than the ingredient. They take part in a phrase match but
 * cannot trigger one, so "הרוטב" in a step does not grab "רוטב רימונים".
 */
export const WEAK_WORDS = new Set([
  'עלה',
  'עלי',
  'שן',
  'שיני',
  'ענף',
  'ענפי',
  'שורש',
  'שורשי',
  'גבעול',
  'גבעולי',
  'פרוסות',
  'חתיכות',
  'חזה',
  'רוטב',
  'אבקת',
  'משחת',
  'מיץ',
  'דפי',
  'מילוי'
])
