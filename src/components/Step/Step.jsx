import { useLayoutEffect, useRef } from 'react'
import { StepTimerBadge, StepTimerLink } from '../StepTimer/StepTimer.jsx'
import { StepAnnotation } from '../StepAnnotation/StepAnnotation.jsx'
import { StepWarning } from '../StepWarning/StepWarning.jsx'
import { useStepTimer } from '../../hooks/useTimers.js'
import { progressLeft } from '../../lib/timerState.js'
import {
  markStepTimerOnScreen,
  watchStepTimer
} from '../../lib/stepVisibility.js'

import { onActivateKey } from '../../utils/a11yUtils.js'
import checkIcon from '../../assets/check-icon.svg'
import './Step.css'

export function Step({
  step,
  recipeId,
  recipeTitle,
  displayNumber,
  isDone,
  onToggleStep,
  ingredients,
  scale
}) {
  const { timer, now, start, pause, clear } = useStepTimer({
    recipeId,
    stepId: step.id,
    label: recipeTitle,
    stepNumber: displayNumber,
    seconds: step.timer || 1
  })
  const hasTimer = !!step.timer
  const status = hasTimer ? timer.status : 'idle'
  const started = status !== 'idle'

  // While this step's timer is fully on screen the timer bar leaves it out.
  const asideRef = useRef(null)
  const timerKey = timer.key
  // Before paint, so the bar never shows a frame of a timer seen here.
  useLayoutEffect(
    () => (started ? watchStepTimer(timerKey, asideRef.current) : undefined),
    [started, timerKey]
  )

  // The card border drains as the progress bar while a timer is started.
  const timerClass = !started
    ? ''
    : status === 'done'
      ? ' recipe-step--timer-done'
      : ` recipe-step--timing${status === 'paused' ? ' recipe-step--timer-paused' : ''}`
  const timerStyle =
    started && status !== 'done'
      ? { '--timer-progress': `${progressLeft(timer, now) * 360}deg` }
      : undefined

  return (
    <div
      id={`step-${step.id}`}
      role='button'
      tabIndex={0}
      aria-pressed={isDone}
      onClick={() => onToggleStep(step.id)}
      onKeyDown={onActivateKey(() => onToggleStep(step.id))}
      className={`recipe-step${isDone ? ' recipe-step--done' : ''}${timerClass}`}
      style={timerStyle}
    >
      <div className='recipe-step__row'>
        <div className='recipe-step__aside' ref={asideRef}>
          <div
            className={`recipe-step__badge${isDone ? ' recipe-step__badge--done' : ''}`}
          >
            {isDone ? (
              <img src={checkIcon} alt='' className='recipe-step__badge-icon' />
            ) : (
              displayNumber
            )}
          </div>
          {started && (
            <StepTimerBadge
              timer={timer}
              now={now}
              onPause={pause}
              onResume={start}
              onDismiss={clear}
            />
          )}
        </div>
        <div
          className={`recipe-step__body${isDone ? ' recipe-step__body--done' : ''}`}
        >
          <p
            className={`recipe-step__text${isDone ? ' recipe-step__text--done' : ''}`}
          >
            <StepAnnotation
              stepText={step.text}
              section={step.section}
              ingredients={ingredients}
              scale={scale}
              isDone={isDone}
              timerSeconds={hasTimer && !started && !isDone ? step.timer : null}
              renderTimer={words => (
                <StepTimerLink
                  words={words}
                  seconds={step.timer}
                  onStart={() => {
                    markStepTimerOnScreen(timer.key)
                    start()
                  }}
                />
              )}
            />
          </p>
          {step.warning && !isDone && <StepWarning>{step.warning}</StepWarning>}
        </div>
      </div>
    </div>
  )
}
