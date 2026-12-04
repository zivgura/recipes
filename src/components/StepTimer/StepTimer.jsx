import { t } from '../../lib/text.js'
import { formatClock } from '../../utils/timerUtils.js'
import { timeLeftMs } from '../../lib/timerState.js'
import './StepTimer.css'

const stopping = fn => e => {
  e.stopPropagation()
  fn()
}

export function ClockIcon({ size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2.4'
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden='true'
    >
      <circle cx='12' cy='13' r='8' />
      <path d='M12 9v4l2.5 2.5M9 2h6' />
    </svg>
  )
}

export function PlayPauseIcon({ playing, size = 11 }) {
  return (
    <svg width={size} height={size} viewBox='0 0 24 24' aria-hidden='true'>
      {playing ? (
        <path fill='currentColor' d='M6 4h4.5v16H6zM13.5 4H18v16h-4.5z' />
      ) : (
        <path
          fill='currentColor'
          d='M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z'
        />
      )}
    </svg>
  )
}

/**
 * The time words in the step text ("חצי שעה"), shown as a link with a small
 * clock. Tapping it starts the step's timer.
 */
export function StepTimerLink({ words, seconds, onStart }) {
  return (
    <button
      type='button'
      className='step-timer-link'
      onClick={stopping(onStart)}
      aria-label={t('timer.startFor', { time: formatClock(seconds) })}
    >
      {words}
      <ClockIcon size={13} />
    </button>
  )
}

/**
 * Under the step number while a timer is started: clock and play/pause icons
 * over the time left. Tapping pauses or resumes; a finished timer is
 * dismissed with a tap.
 */
export function StepTimerBadge({ timer, now, onPause, onResume, onDismiss }) {
  const { status } = timer
  const clock = formatClock(Math.ceil(timeLeftMs(timer, now) / 1000))

  if (status === 'done') {
    return (
      <button
        type='button'
        className='step-timer-badge step-timer-badge--done'
        onClick={stopping(onDismiss)}
        aria-label={t('timer.dismiss')}
      >
        <ClockIcon />
        <span className='step-timer-badge__time' role='status'>
          {t('timer.done')}
        </span>
      </button>
    )
  }

  const running = status === 'running'
  return (
    <button
      type='button'
      className={`step-timer-badge${running ? '' : ' step-timer-badge--paused'}`}
      onClick={stopping(running ? onPause : onResume)}
      aria-label={t(running ? 'timer.pause' : 'timer.resume', { time: clock })}
    >
      <span className='step-timer-badge__icons'>
        <ClockIcon />
        <PlayPauseIcon playing={running} />
      </span>
      <span className='step-timer-badge__time' dir='ltr' role='timer'>
        {clock}
      </span>
    </button>
  )
}
