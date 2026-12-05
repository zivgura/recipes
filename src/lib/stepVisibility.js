/**
 * Which started step timers are fully on screen right now, so the timer bar
 * can leave out the ones the cook can already see in their step.
 *
 * A small external store for `useSyncExternalStore`: the snapshot is a Set of
 * timer keys, replaced (never changed in place) whenever it changes.
 */

/** @type {Set<string>} */
let onScreen = new Set()
const listeners = new Set()
/** @type {WeakMap<Element, string>} */
const keyOf = new WeakMap()
/** @type {IntersectionObserver | null} */
let observer = null

function emit() {
  for (const listener of listeners) listener()
}

function setShown(key, shown) {
  if (shown === onScreen.has(key)) return
  onScreen = new Set(onScreen)
  if (shown) onScreen.add(key)
  else onScreen.delete(key)
  emit()
}

function fullyInView(element) {
  const rect = element.getBoundingClientRect?.()
  if (!rect || rect.width === 0) return false
  return (
    rect.top >= 0 &&
    rect.bottom <= globalThis.innerHeight &&
    rect.left >= 0 &&
    rect.right <= globalThis.innerWidth
  )
}

function getObserver() {
  if (observer || typeof IntersectionObserver === 'undefined') return observer
  observer = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        const key = keyOf.get(entry.target)
        // Fully visible only: half a timer is not enough to read it.
        if (key) setShown(key, entry.intersectionRatio >= 0.99)
      }
    },
    { threshold: [0, 0.99, 1] }
  )
  return observer
}

/**
 * Watch the element that shows a step's timer. Returns the function that
 * stops watching (for a `useEffect` cleanup).
 * @param {string} key timer key
 * @param {Element | null} element
 */
export function watchStepTimer(key, element) {
  const o = getObserver()
  if (!o || !element) return () => {}
  keyOf.set(element, key)
  // Answer at once, so a timer started from its step never flashes into the
  // bar while the observer's first report is still on its way.
  setShown(key, fullyInView(element))
  o.observe(element)
  return () => {
    o.unobserve(element)
    keyOf.delete(element)
    setShown(key, false)
  }
}

/**
 * The cook just tapped this step's timer, so it is on screen: say so before
 * the timer starts, so the bar does not show it for a moment.
 * @param {string} key timer key
 */
export function markStepTimerOnScreen(key) {
  setShown(key, true)
}

export const subscribeOnScreen = listener => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getOnScreen = () => onScreen
