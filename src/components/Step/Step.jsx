import { StepTimer } from '../StepTimer/StepTimer.jsx'
import { StepAnnotation } from '../StepAnnotation/StepAnnotation.jsx'
import { t } from '../../lib/text.js'
import { StepWarning } from '../StepWarning/StepWarning.jsx'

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
  return (
    <div
      id={`step-${step.id}`}
      role='button'
      tabIndex={0}
      aria-pressed={isDone}
      onClick={() => onToggleStep(step.id)}
      onKeyDown={onActivateKey(() => onToggleStep(step.id))}
      className={`recipe-step${isDone ? ' recipe-step--done' : ''}`}
    >
      <div className='recipe-step__row'>
        <div
          className={`recipe-step__badge${isDone ? ' recipe-step__badge--done' : ''}`}
        >
          {isDone ? (
            <img src={checkIcon} alt='' className='recipe-step__badge-icon' />
          ) : (
            displayNumber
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
            />
          </p>
          {step.warning && !isDone && <StepWarning>{step.warning}</StepWarning>}
          {step.timer && (
            <StepTimer
              recipeId={recipeId}
              stepId={step.id}
              label={t('timer.stepLabel', {
                recipe: recipeTitle,
                number: displayNumber
              })}
              seconds={step.timer}
              isDone={isDone}
            />
          )}
        </div>
      </div>
    </div>
  )
}
