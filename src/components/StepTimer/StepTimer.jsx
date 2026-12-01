import { useState, useEffect, useRef, useCallback } from 'react'
import { remainingSeconds } from '../../utils/timerUtils.js'
import './StepTimer.css'

export function StepTimer({ seconds }) {
  const [timeLeft, setTimeLeft] = useState(seconds)
  const [running, setRunning] = useState(false)
  // Wall-clock moment the timer should hit zero. Using timestamps (not a
  // decrementing counter) keeps the time correct when the phone sleeps or the
  // tab is in the background and the browser throttles intervals.
  const endAtRef = useRef(0)
  const wakeLockRef = useRef(null)

  const finish = useCallback(() => {
    setTimeLeft(0)
    setRunning(false)
    try {
      navigator.vibrate?.([300, 150, 300, 150, 300])
    } catch {}
  }, [])

  const tick = useCallback(() => {
    const left = remainingSeconds(endAtRef.current, Date.now())
    if (left <= 0) finish()
    else setTimeLeft(left)
  }, [finish])

  useEffect(() => {
    if (!running) return
    const id = setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [running, tick])

  // Keep the screen awake while a timer runs (where supported).
  useEffect(() => {
    if (!running || !('wakeLock' in navigator)) return
    let cancelled = false
    const acquire = async () => {
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (cancelled) lock.release().catch(() => {})
        else wakeLockRef.current = lock
      } catch {}
    }
    acquire()
    // Wake locks are released when the tab is hidden; re-acquire on return.
    const onVisible = () => {
      if (document.visibilityState === 'visible') acquire()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      wakeLockRef.current?.release().catch(() => {})
      wakeLockRef.current = null
    }
  }, [running])

  const toggleRunning = () => {
    if (running) {
      setRunning(false)
      return
    }
    endAtRef.current = Date.now() + timeLeft * 1000
    setRunning(true)
  }

  const reset = () => {
    setTimeLeft(seconds)
    setRunning(false)
  }

  const mins = Math.floor(timeLeft / 60),
    secs = timeLeft % 60
  const done = timeLeft === 0,
    pct = timeLeft / seconds,
    circ = 2 * Math.PI * 13
  return (
    <div
      onClick={e => e.stopPropagation()}
      className={`step-timer${done ? ' step-timer--complete' : ''}`}
    >
      <svg width='30' height='30'>
        <circle
          cx='15'
          cy='15'
          r='13'
          fill='none'
          stroke={done ? 'var(--color-accent)' : 'var(--color-brand-light)'}
          strokeWidth='2.5'
        />
        {!done && (
          <circle
            cx='15'
            cy='15'
            r='13'
            fill='none'
            stroke='var(--color-brand)'
            strokeWidth='2.5'
            strokeLinecap='round'
            strokeDasharray={`${pct * circ} ${circ}`}
            strokeDashoffset={circ * 0.25}
            className='step-timer__svg-progress'
          />
        )}
        {done ? (
          <text
            x='15'
            y='20'
            textAnchor='middle'
            fontSize='13'
            fill='var(--color-accent)'
            fontWeight='600'
          >
            ✓
          </text>
        ) : (
          <text
            x='15'
            y='19.5'
            textAnchor='middle'
            fontSize='7.5'
            fill='var(--color-brand)'
            fontFamily='inherit'
            fontWeight='600'
          >
            {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
          </text>
        )}
      </svg>
      <button
        type='button'
        onClick={e => {
          e.stopPropagation()
          if (!done) toggleRunning()
        }}
        disabled={done}
        className={`step-timer__btn-main${done ? ' step-timer__btn-main--done' : ''}${running && !done ? ' step-timer__btn-main--running' : ''}`}
      >
        {done ? 'הסתיים ✓' : running ? 'השהה' : 'התחל'}
      </button>
      {!done && (
        <button
          type='button'
          onClick={e => {
            e.stopPropagation()
            reset()
          }}
          className='step-timer__btn-reset'
          aria-label='אפס טיימר'
        >
          ↺
        </button>
      )}
    </div>
  )
}
