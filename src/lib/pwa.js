/**
 * True when the app runs as an installed PWA (home-screen / standalone window),
 * where the browser's own reload button and address bar are not available.
 * `navigator.standalone` covers iOS Safari.
 *
 * @param {Window} [win]
 */
export function isStandalone(win = globalThis.window) {
  if (!win) return false
  return Boolean(
    win.matchMedia?.('(display-mode: standalone)')?.matches ||
    win.navigator?.standalone === true
  )
}

function waitForActivation(worker, timeoutMs) {
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer)
      worker.removeEventListener('statechange', onChange)
      resolve()
    }
    const onChange = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') done()
    }
    const timer = setTimeout(done, timeoutMs)
    worker.addEventListener('statechange', onChange)
    onChange()
  })
}

/**
 * Reloads the app, first checking for a newer deployed version. Does not touch
 * Google Drive or the recipe cache: the reload uses whatever is cached.
 *
 * @param {{ win?: Window, timeoutMs?: number }} [options]
 */
export async function refreshApp({
  win = globalThis.window,
  timeoutMs = 4000
} = {}) {
  try {
    const reg = await win.navigator.serviceWorker?.getRegistration()
    if (reg) {
      await reg.update()
      const worker = reg.installing || reg.waiting
      // A new version was found: let it activate so the reload uses it.
      if (worker) await waitForActivation(worker, timeoutMs)
    }
  } catch {
    // Offline or no service worker: a plain reload is still the right thing.
  }
  win.location.reload()
}
