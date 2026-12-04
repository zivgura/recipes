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

function secondsOf(m) {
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
  if (from !== undefined) return toNumber(from) * UNIT_SECONDS[unit]
  if (half) return 1800
  if (quarter) return 900
  if (hourAndHalf) return 5400
  if (minuteAndHalf) return 90
  if (twoHours) return 7200
  if (twoMinutes) return 120
  if (minute) return 60
  if (hour) return 3600
  return 0
}

/**
 * Every duration written in the text, with where it sits.
 * @param {string} text
 * @returns {{ start: number, end: number, seconds: number }[]}
 */
export function findDurations(text) {
  const out = []
  for (const m of text.matchAll(DURATION)) {
    const seconds = Math.round(secondsOf(m))
    if (seconds > 0)
      out.push({ start: m.index, end: m.index + m[0].length, seconds })
  }
  return out
}

/**
 * Where the step's timer is written in the text ("חצי שעה"), so it can be
 * shown as the button that starts the timer; null when it is not in `text`.
 * @param {string} text
 * @param {number} seconds the step's timer
 */
export function findTimerPhrase(text, seconds) {
  return findDurations(text).find(d => d.seconds === seconds) ?? null
}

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
  const found = new Set(findDurations(text).map(d => d.seconds))
  return found.size === 1 ? [...found][0] : null
}
