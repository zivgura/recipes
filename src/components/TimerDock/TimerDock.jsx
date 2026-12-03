import { useEffect, useRef } from 'react'
import { timerActions, useActiveTimers } from '../../hooks/useTimers.js'
import { t } from '../../lib/text.js'
import { formatClock } from '../../utils/timerUtils.js'
import { timeLeftMs } from '../../lib/timerState.js'
import './TimerDock.css'

/**
 * Bar at the bottom of the screen with every started timer, on every page, so
 * a timer is never lost behind a scroll, a ticked step or another recipe.
 * Tapping a timer's name opens its step.
 */
export function TimerDock({ onOpenTimer }) {
  const { timers, now } = useActiveTimers()
  const ref = useRef(null)
  const doneCount = timers.filter(t => t.status === 'done').length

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
  }, [timers.length])

  // Flash the tab title while a finished timer waits to be dismissed.
  useEffect(() => {
    if (!doneCount) return
    const original = document.title
    document.title = `⏰ ${t('timerDock.done')} · ${original}`
    return () => {
      document.title = original
    }
  }, [doneCount])

  if (timers.length === 0) return null

  return (
    <section
      ref={ref}
      className='timer-dock'
      dir='rtl'
      aria-label={t('timerDock.region')}
    >
      {timers.map(timer => {
        const finished = timer.status === 'done'
        const running = timer.status === 'running'
        const clock = formatClock(Math.ceil(timeLeftMs(timer, now) / 1000))
        return (
          <div
            key={timer.key}
            className={`timer-dock__item${finished ? ' timer-dock__item--done' : ''}`}
          >
            <button
              type='button'
              className='timer-dock__label'
              onClick={() => onOpenTimer?.(timer)}
            >
              {timer.label}
            </button>
            <span className='timer-dock__clock' dir='ltr' role='timer'>
              {finished ? t('timerDock.done') : clock}
            </span>
            {!finished && (
              <button
                type='button'
                className='timer-dock__btn'
                onClick={() =>
                  running
                    ? timerActions.pause(timer)
                    : timerActions.start(timer)
                }
              >
                {running ? t('timerDock.pause') : t('timerDock.resume')}
              </button>
            )}
            <button
              type='button'
              className='timer-dock__btn timer-dock__btn--icon'
              onClick={() => timerActions.clear(timer.key)}
              aria-label={t('timerDock.dismiss')}
            >
              ✕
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
