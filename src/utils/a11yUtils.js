/**
 * Keyboard handler that makes a non-<button> element behave like a button:
 * Enter or Space activates it. Ignores keys pressed on nested controls (for
 * example the timer buttons inside a step) so they keep their own behavior.
 *
 * @param {() => void} activate
 */
export function onActivateKey(activate) {
  return e => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      activate()
    }
  }
}
