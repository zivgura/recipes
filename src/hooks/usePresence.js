import { useEffect, useState } from 'react'

/**
 * Keeps items that just left a list around for `ms` more, marked `leaving`,
 * so they can animate out instead of vanishing. Items keep their place.
 *
 * @template {{ key: string }} T
 * @param {T[]} items the items that should show now
 * @param {number} [ms] how long a leaving item stays
 * @returns {{ item: T, leaving: boolean }[]}
 */
export function usePresence(items, ms = 240) {
  const keys = items.map(item => item.key).join('\n')
  const [seenKeys, setSeenKeys] = useState(keys)
  const [order, setOrder] = useState(() => items.map(item => item.key))
  const [known, setKnown] = useState(
    () => new Map(items.map(item => [item.key, item]))
  )
  const [leaving, setLeaving] = useState(() => new Map())

  const current = new Map(items.map(item => [item.key, item]))

  // The list changed: note what left (while rendering, as React suggests for
  // state that follows props, so no frame shows it gone before it animates).
  if (keys !== seenKeys) {
    const nextLeaving = new Map()
    for (const key of order) {
      if (current.has(key)) continue
      const old = leaving.get(key) ?? known.get(key)
      if (old) nextLeaving.set(key, old)
    }
    setSeenKeys(keys)
    setKnown(current)
    setLeaving(nextLeaving)
    setOrder([
      ...order.filter(key => current.has(key) || nextLeaving.has(key)),
      ...items.map(item => item.key).filter(key => !order.includes(key))
    ])
  }

  useEffect(() => {
    if (leaving.size === 0) return
    const id = setTimeout(() => setLeaving(new Map()), ms)
    return () => clearTimeout(id)
  }, [leaving, ms])

  return order
    .map(key =>
      current.has(key)
        ? { item: current.get(key), leaving: false }
        : leaving.has(key)
          ? { item: leaving.get(key), leaving: true }
          : null
    )
    .filter(Boolean)
}
