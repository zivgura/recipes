/**
 * Whole seconds left until `endAt` (ms epoch), rounded up so the display
 * reaches 00:00 exactly when the timer finishes. Never negative.
 */
export function remainingSeconds(endAt, now) {
  return Math.max(0, Math.ceil((endAt - now) / 1000))
}
