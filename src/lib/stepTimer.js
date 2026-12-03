const NUM = '(\\d+(?:[.,]\\d+)?)'
const RANGE_DASH = '[-–—־]'
const HE = 'א-ת'
// Hebrew one-letter prefixes: כ (about), ב (in), ל (for): "כחצי שעה", "לכשעה"
const PRE = '[כבל]{0,2}'

/** Seconds per unit word (Hebrew singular and plural). */
const UNIT_SECONDS = {
  דקות: 60,
  דקה: 60,
  שעות: 3600,
  שעה: 3600,
  שניות: 1,
  שנייה: 1,
  שניה: 1
}

// One pass over the text; at each position the first matching alternative wins.
// Plain "דקות" with no number is deliberately NOT matched: it also means
// "thin" ("פרוסות דקות").
const DURATION = new RegExp(
  [
    // "20 דקות", "כ-5 דקות", "30–40 דקות", "1.5 שעות"
    `${NUM}(?:\\s*${RANGE_DASH}\\s*${NUM})?\\s*(דקות|דקה|שעות|שעה|שניות|שנייה|שניה)(?![${HE}])`,
    `(?<![${HE}])${PRE}(חצי\\s+שעה)(?![${HE}])`,
    `(?<![${HE}])${PRE}(רבע\\s+שעה)(?![${HE}])`,
    `(?<![${HE}])${PRE}(שעה\\s+וחצי)(?![${HE}])`,
    `(?<![${HE}])${PRE}(דקה\\s+וחצי)(?![${HE}])`,
    `(?<![${HE}])${PRE}(שעתיים)(?![${HE}])`,
    `(?<![${HE}])${PRE}(דקתיים)(?![${HE}])`,
    // bare "דקה" / "שעה", optionally with a prefix ("כדקה", "לכשעה")
    `(?<![${HE}])${PRE}(דקה)(?![${HE}])`,
    `(?<![${HE}])${PRE}(שעה)(?![${HE}])`
  ].join('|'),
  'g'
)

const toNumber = s => Number(s.replace(',', '.'))

/**
 * Seconds for a step, read from a duration written in its text, or null.
 *
 * - A range ("30–40 דקות") uses the shorter time: an early alert is less
 *   harmful than a late one.
 * - A step that mentions two different durations is ambiguous, so it gets no
 *   timer rather than a guess.
 * @param {string} text
 * @returns {number | null}
 */
export function parseStepTimer(text) {
  const found = new Set()
  for (const m of text.matchAll(DURATION)) {
    const [
      ,
      from,
      ,
      unit,
      half,
      quarter,
      hourAndHalf,
      minuteAndHalf,
      twoHours,
      twoMinutes,
      minute,
      hour
    ] = m
    let seconds
    if (from !== undefined) seconds = toNumber(from) * UNIT_SECONDS[unit]
    else if (half) seconds = 1800
    else if (quarter) seconds = 900
    else if (hourAndHalf) seconds = 5400
    else if (minuteAndHalf) seconds = 90
    else if (twoHours) seconds = 7200
    else if (twoMinutes) seconds = 120
    else if (minute) seconds = 60
    else if (hour) seconds = 3600
    if (seconds > 0) found.add(Math.round(seconds))
  }
  return found.size === 1 ? [...found][0] : null
}
