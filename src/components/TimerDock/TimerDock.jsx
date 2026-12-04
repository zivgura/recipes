import { useEffect, useRef, useSyncExternalStore } from 'react'
import { timerActions, useActiveTimers } from '../../hooks/useTimers.js'
import { usePresence } from '../../hooks/usePresence.js'
import { t } from '../../lib/text.js'
import { formatClock } from '../../utils/timerUtils.js'
import { timeLeftMs } from '../../lib/timerState.js'
import { PlayPauseIcon } from '../StepTimer/StepTimer.jsx'
import { getOnScreen, subscribeOnScreen } from '../../lib/stepVisibility.js'
import './TimerDock.css'

/**
 * Bar at the bottom of the screen with every started timer, on every page, so
 * a timer is never lost behind a scroll, a ticked step or another recipe.
 * Tapping a timer's name opens its step. A timer whose step is fully on
 * screen is left out, since the step itself shows it.
 */
export function TimerDock({ onOpenTimer }) {
  const { timers: active, now } = useActiveTimers()
  // A timer whose step is on screen already shows there; the bar skips it.
  const onScreen = useSyncExternalStore(subscribeOnScreen, getOnScreen)
  const timers = active.filter(timer => !onScreen.has(timer.key))
  // Rows that just left stay a moment longer, to slide out softly.
  const rows = usePresence(timers)
  const closing = rows.length > 0 && rows.every(row => row.leaving)
  const ref = useRef(null)
  const doneCount = active.filter(t => t.status === 'done').length

  // Keep page content clear of the bar.
  useEffect(() => {
    const root = document.documentElement
    const el = ref.current
    if (!el) {
      root.style.removeProperty('--timer-dock-space')
      return
    }
    const update = () =>
      // bar height plus its distance from the screen edge
      root.style.setProperty('--timer-dock-space', `${el.offsetHeight + 24}px`)
    update()
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    observer?.observe(el)
    return () => {
      observer?.disconnect()
      root.style.removeProperty('--timer-dock-space')
    }
  }, [rows.length])

  // Flash the tab title while a finished timer waits to be dismissed.
  useEffect(() => {
    if (!doneCount) return
    const original = document.title
    document.title = `⏰ ${t('timerDock.done')} · ${original}`
    return () => {
      document.title = original
    }
  }, [doneCount])

  if (rows.length === 0) return null

  return (
    <section
      ref={ref}
      className={`timer-dock${closing ? ' timer-dock--closing' : ''}`}
      dir='rtl'
      aria-label={t('timerDock.region')}
    >
      {rows.map(({ item: timer, leaving }) => {
        const finished = timer.status === 'done'
        const running = timer.status === 'running'
        const clock = formatClock(Math.ceil(timeLeftMs(timer, now) / 1000))
        return (
          <div
            key={timer.key}
            className={`timer-dock__item${finished ? ' timer-dock__item--done' : ''}${timer.status === 'paused' ? ' timer-dock__item--paused' : ''}${leaving ? ' timer-dock__item--leaving' : ''}`}
            aria-hidden={leaving || undefined}
            inert={leaving || undefined}
          >
            <button
              type='button'
              className='timer-dock__name'
              onClick={() => onOpenTimer?.(timer)}
              aria-label={t('timerDock.open', {
                name: timer.stepNumber
                  ? `${timer.label} · ${t('timer.stepNumber', { number: timer.stepNumber })}`
                  : timer.label
              })}
            >
              {timer.stepNumber && (
                <span className='timer-dock__badge' aria-hidden='true'>
                  {timer.stepNumber}
                </span>
              )}
              <span className='timer-dock__recipe'>{timer.label}</span>
            </button>

            <span className='timer-dock__clock' dir='ltr' role='timer'>
              {finished ? t('timerDock.done') : clock}
            </span>

            {!finished && (
              <div className='timer-dock__controls'>
                <button
                  type='button'
                  className='timer-dock__btn'
                  dir='ltr'
                  onClick={() => timerActions.adjust(timer, 60)}
                  aria-label={t('timerDock.addMinute')}
                >
                  +1
                </button>
                <button
                  type='button'
                  className='timer-dock__btn timer-dock__btn--main'
                  onClick={() =>
                    running
                      ? timerActions.pause(timer)
                      : timerActions.start(timer)
                  }
                  aria-label={t(
                    running ? 'timerDock.pause' : 'timerDock.resume'
                  )}
                >
                  <PlayPauseIcon playing={running} size={14} />
                </button>
                <button
                  type='button'
                  className='timer-dock__btn'
                  dir='ltr'
                  onClick={() => timerActions.adjust(timer, -60)}
                  aria-label={t('timerDock.removeMinute')}
                >
                  −1
                </button>
              </div>
            )}

            <button
              type='button'
              className='timer-dock__close'
              onClick={() => timerActions.clear(timer.key)}
              aria-label={t('timerDock.dismiss')}
            >
              <svg
                width='12'
                height='12'
                viewBox='0 0 24 24'
                fill='none'
                stroke='currentColor'
                strokeWidth='3'
                strokeLinecap='round'
                aria-hidden='true'
              >
                <path d='M6 6l12 12M18 6L6 18' />
              </svg>
            </button>
          </div>
        )
      })}
      <span className='timer-dock__sr' role='status'>
        {doneCount > 0 ? t('timerDock.done') : ''}
      </span>
    </section>
  )
}
