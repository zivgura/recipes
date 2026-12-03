import { useStepTimer } from '../../hooks/useTimers.js'
import { t } from '../../lib/text.js'
import { formatClock } from '../../utils/timerUtils.js'
import { progressLeft, timeLeftMs } from '../../lib/timerState.js'
import './StepTimer.css'

const ADJUST_SECONDS = 60

export function StepTimer({ recipeId, stepId, label, seconds, isDone }) {
  const { timer, now, start, pause, adjust, clear } = useStepTimer({
    recipeId,
    stepId,
    label,
    seconds
  })
  const { status } = timer
  const finished = status === 'done'
  const running = status === 'running'
  const started = status !== 'idle'

  // A step that is ticked off hides a timer that was never started, but one in
  // progress stays so it keeps counting and can still be stopped.
  if (isDone && !started) return null

  const leftMs = timeLeftMs(timer, now)
  const clock = formatClock(Math.ceil(leftMs / 1000))
  const stop = fn => e => {
    e.stopPropagation()
    fn()
  }

  return (
    <div
      onClick={e => e.stopPropagation()}
      className={`step-timer${finished ? ' step-timer--complete' : ''}${running ? ' step-timer--running' : ''}`}
    >
      <div className='step-timer__top'>
        <span
          className='step-timer__clock'
          role='timer'
          dir='ltr'
          aria-label={clock}
        >
          {finished ? '00:00' : clock}
        </span>
        {!finished && (
          <div className='step-timer__adjust'>
            <button
              type='button'
              className='step-timer__btn-round'
              onClick={stop(() => adjust(-ADJUST_SECONDS))}
              aria-label={t('timer.removeMinute')}
            >
              −1
            </button>
            <button
              type='button'
              className='step-timer__btn-round'
              onClick={stop(() => adjust(ADJUST_SECONDS))}
              aria-label={t('timer.addMinute')}
            >
              +1
            </button>
          </div>
        )}
      </div>

      <div className='step-timer__bar' aria-hidden='true'>
        <div
          className='step-timer__bar-fill'
          style={{
            transform: `scaleX(${finished ? 0 : progressLeft(timer, now)})`
          }}
        />
      </div>

      <div className='step-timer__actions'>
        {finished ? (
          <>
            <span className='step-timer__done-text' role='status'>
              {t('timer.done')} ✓
            </span>
            <button
              type='button'
              className='step-timer__btn-main'
              onClick={stop(() => {
                clear()
                start()
              })}
            >
              {t('timer.restart')}
            </button>
            <button
              type='button'
              className='step-timer__btn-reset'
              onClick={stop(clear)}
              aria-label={t('timer.clear')}
            >
              ↺
            </button>
          </>
        ) : (
          <>
            <button
              type='button'
              className={`step-timer__btn-main${running ? ' step-timer__btn-main--running' : ''}`}
              onClick={stop(running ? pause : start)}
            >
              {running
                ? t('timer.pause')
                : status === 'paused'
                  ? t('timer.resume')
                  : t('timer.start')}
            </button>
            {started && (
              <button
                type='button'
                className='step-timer__btn-reset'
                onClick={stop(clear)}
                aria-label={t('timer.clear')}
              >
                ↺
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
