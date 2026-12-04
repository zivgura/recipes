import { t } from './text.js'

const ASKED_KEY = 'rcp_notif_asked'

/** @type {AudioContext | null} */
let audioCtx = null

/**
 * Call from the tap that starts a timer. Browsers (iOS especially) only allow
 * sound after a user gesture, so the audio context is created and resumed
 * here, and notification permission is asked for once.
 */
export function primeAlerts() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (AudioContextClass) {
      audioCtx ??= new AudioContextClass()
      audioCtx.resume?.()
    }
  } catch {}
  try {
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default' &&
      !localStorage.getItem(ASKED_KEY)
    ) {
      localStorage.setItem(ASKED_KEY, '1')
      Notification.requestPermission()?.catch?.(() => {})
    }
  } catch {}
}

/** Two groups of three short beeps. */
export function playBeeps() {
  const ctx = audioCtx
  if (!ctx || ctx.state === 'closed') return
  try {
    const start = ctx.currentTime + 0.05
    for (let group = 0; group < 2; group++) {
      for (let i = 0; i < 3; i++) {
        const at = start + group * 1.2 + i * 0.3
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = 880
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.exponentialRampToValueAtTime(0.4, at + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2)
        osc.connect(gain).connect(ctx.destination)
        osc.start(at)
        osc.stop(at + 0.22)
      }
    }
  } catch {}
}

async function showNotification(timer) {
  if (typeof Notification === 'undefined') return
  if (Notification.permission !== 'granted') return
  const options = {
    body: timer.stepNumber
      ? `${timer.label} · ${t('timer.stepNumber', { number: timer.stepNumber })}`
      : timer.label,
    tag: timer.key,
    icon: `${import.meta.env.BASE_URL}icons/icon-192.png`,
    vibrate: [300, 150, 300, 150, 300]
  }
  try {
    const registration = await navigator.serviceWorker?.getRegistration()
    if (registration?.showNotification) {
      await registration.showNotification(t('timerAlert.doneTitle'), options)
    } else {
      new Notification(t('timerAlert.doneTitle'), options)
    }
  } catch {}
}

/** Everything that tells the cook a timer is done. Best effort on every device. */
export function alertTimerDone(timer) {
  playBeeps()
  try {
    navigator.vibrate?.([300, 150, 300, 150, 300])
  } catch {}
  if (
    typeof document !== 'undefined' &&
    document.visibilityState !== 'visible'
  ) {
    showNotification(timer)
  }
}
