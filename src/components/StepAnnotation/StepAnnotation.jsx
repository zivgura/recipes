import { annotateStep, breakSentences } from '../../utils/recipeUtils.js'
import { findTimerPhrase } from '../../lib/stepTimer.js'
import './StepAnnotation.css'

export function StepAnnotation({
  stepText,
  ingredients,
  scale,
  isDone,
  section,
  timerSeconds,
  renderTimer
}) {
  let timerShown = false
  return annotateStep(
    breakSentences(stepText),
    ingredients,
    scale,
    section
  ).map((segment, index) => {
    if (segment.ingredient && segment.formattedAmount) {
      return (
        <span key={index}>
          {segment.text}
          <span
            className={`step-annotation__amount${isDone ? ' step-annotation__amount--muted' : ''}`}
          >
            ({segment.formattedAmount})
          </span>
        </span>
      )
    }
    const phrase =
      !timerShown && timerSeconds && renderTimer
        ? findTimerPhrase(segment.text, timerSeconds)
        : null
    if (!phrase) return <span key={index}>{segment.text}</span>
    timerShown = true
    return (
      <span key={index}>
        {segment.text.slice(0, phrase.start)}
        {renderTimer(segment.text.slice(phrase.start, phrase.end))}
        {segment.text.slice(phrase.end)}
      </span>
    )
  })
}
