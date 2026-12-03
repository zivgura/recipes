import { annotateStep } from '../../utils/recipeUtils.js'
import './StepAnnotation.css'

export function StepAnnotation({
  stepText,
  ingredients,
  scale,
  isDone,
  section
}) {
  return annotateStep(stepText, ingredients, scale, section).map(
    (segment, index) =>
      segment.ingredient && segment.formattedAmount ? (
        <span key={index}>
          {segment.text}
          <span
            className={`step-annotation__amount${isDone ? ' step-annotation__amount--muted' : ''}`}
          >
            ({segment.formattedAmount})
          </span>
        </span>
      ) : (
        <span key={index}>{segment.text}</span>
      )
  )
}
