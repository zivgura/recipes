const PREFIX = 'rcp_progress_v1_'
/** Progress older than this is dropped (the next cooking session starts fresh). */
export const PROGRESS_TTL_MS = 24 * 60 * 60 * 1000

const EMPTY = { scale: 1, done: {}, checkedIngs: {} }

function defaultStorage() {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/**
 * Saved cooking progress for a recipe: serving scale, completed steps and
 * checked ingredients.
 *
 * @param {string} recipeId
 * @param {number} [now]
 * @param {Storage} [storage]
 * @returns {{ scale: number, done: Record<string, boolean>, checkedIngs: Record<string, boolean> }}
 */
export function readProgress(
  recipeId,
  now = Date.now(),
  storage = defaultStorage()
) {
  try {
    const raw = storage?.getItem(PREFIX + recipeId)
    if (!raw) return { ...EMPTY }
    const p = JSON.parse(raw)
    if (!p || now - Number(p.savedAt) > PROGRESS_TTL_MS) return { ...EMPTY }
    return {
      scale: typeof p.scale === 'number' && p.scale >= 0.5 ? p.scale : 1,
      done: p.done && typeof p.done === 'object' ? p.done : {},
      checkedIngs:
        p.checkedIngs && typeof p.checkedIngs === 'object' ? p.checkedIngs : {}
    }
  } catch {
    return { ...EMPTY }
  }
}

/**
 * Saves progress, or removes the entry when there is nothing worth keeping.
 */
export function writeProgress(
  recipeId,
  { scale, done, checkedIngs },
  now = Date.now(),
  storage = defaultStorage()
) {
  try {
    const key = PREFIX + recipeId
    const isDefault =
      scale === 1 &&
      !Object.values(done).some(Boolean) &&
      !Object.values(checkedIngs).some(Boolean)
    if (isDefault) storage?.removeItem(key)
    else
      storage?.setItem(
        key,
        JSON.stringify({ scale, done, checkedIngs, savedAt: now })
      )
  } catch {}
}

/**
 * Removes every saved progress entry (used on logout, so the next person or
 * session starts every recipe fresh).
 *
 * @param {Storage} [storage]
 */
export function clearAllProgress(storage = defaultStorage()) {
  try {
    if (!storage) return
    const keys = []
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i)
      if (k && k.startsWith(PREFIX)) keys.push(k)
    }
    keys.forEach(k => storage.removeItem(k))
  } catch {}
}
