import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useCallback,
  useContext
} from 'react'
import { useSwipeable } from 'react-swipeable'
import { ArrowRight, RotateCcw } from 'lucide-react'
import { fmtAmt } from '../../utils/recipeUtils.js'
import { recipeCategoryList } from '../../lib/recipeCatalog.js'
import { DriveAuthContext } from '../../context/DriveAuthContext.jsx'
import { canSeeDriveLink, driveFileUrl } from '../../lib/driveConfig.js'
import { Section } from '../../components/Section/Section.jsx'
import { Step } from '../../components/Step/Step.jsx'
import { RecipeDone } from '../../components/RecipeDone/RecipeDone.jsx'

import { readProgress, writeProgress } from '../../lib/recipeProgress.js'
import checkIcon from '../../assets/check-icon.svg'
import './RecipePage.css'

const EDGE_BACK_PX = 40
const MIN_BACK_SWIPE_PX = 56
const MIN_TAB_SWIPE_PX = 48

const totalStepsOf = recipe =>
  recipe.sections.reduce((a, s) => a + s.steps.length, 0)

export function RecipePage({ recipe, onBack, focusStep }) {
  const { userEmail } = useContext(DriveAuthContext)
  const showDriveLink = canSeeDriveLink(userEmail) && !!recipe.id
  // Restore progress (scale, finished steps, checked ingredients) after a refresh
  const [saved] = useState(() => readProgress(recipe.id))
  const [scale, setScale] = useState(saved.scale)
  const [done, setDone] = useState(saved.done)
  const [checkedIngs, setCheckedIngs] = useState(saved.checkedIngs)
  // const [recipeLayout, setRecipeLayout] = useState('combined')
  const [recipeTab, setRecipeTab] = useState(() =>
    focusStep ? 'directions' : 'ingredients'
  )
  // A step asked for from the timer bar: switch to the instructions (here,
  // while rendering, as React suggests for state that follows a prop) and
  // scroll to it once it is on screen (the effect below).
  const [shownFocus, setShownFocus] = useState(focusStep)
  if (focusStep !== shownFocus) {
    setShownFocus(focusStep)
    if (focusStep) setRecipeTab('directions')
  }
  useEffect(() => {
    if (!focusStep) return
    const id = setTimeout(() => {
      document
        .getElementById(`step-${focusStep.stepId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 80)
    return () => clearTimeout(id)
  }, [focusStep])
  // A recipe restored as already finished should not re-open the "done" modal.
  const [recipeDoneDismissed, setRecipeDoneDismissed] = useState(
    () =>
      totalStepsOf(recipe) > 0 &&
      Object.values(saved.done).filter(Boolean).length >= totalStepsOf(recipe)
  )
  useEffect(() => {
    writeProgress(recipe.id, { scale, done, checkedIngs })
  }, [recipe.id, scale, done, checkedIngs])
  const isSplit = true
  const showIngredients = !isSplit || recipeTab === 'ingredients'
  const showDirections = !isSplit || recipeTab === 'directions'
  const totalSteps = recipe.sections.reduce((a, s) => a + s.steps.length, 0)
  const toggleStepDone = id =>
    setDone(d => {
      const next = { ...d, [id]: !d[id] }
      if (Object.values(next).filter(Boolean).length < totalSteps) {
        setRecipeDoneDismissed(false)
      }
      return next
    })
  const toggleIngredientChecked = id =>
    setCheckedIngs(d => ({ ...d, [id]: !d[id] }))
  const doneCount = Object.values(done).filter(Boolean).length
  const progress = doneCount / totalSteps
  const checkedIngCount = Object.values(checkedIngs).filter(Boolean).length
  const ingredientBlocks =
    recipe.ingredientSections && recipe.ingredientSections.length > 1
      ? recipe.ingredientSections
      : [{ title: null, ingredients: recipe.ingredients }]
  const heroRef = useRef(null)
  const [toolbarScrolled, setToolbarScrolled] = useState(false)
  const tabBarRef = useRef(null)
  const tabIngredientsRef = useRef(null)
  const tabDirectionsRef = useRef(null)
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 })

  const updateTabIndicator = useCallback(() => {
    const bar = tabBarRef.current
    const tab =
      recipeTab === 'ingredients'
        ? tabIngredientsRef.current
        : tabDirectionsRef.current
    if (!bar || !tab) return
    const barRect = bar.getBoundingClientRect()
    const tabRect = tab.getBoundingClientRect()
    setTabIndicator({
      left: tabRect.left - barRect.left,
      width: tabRect.width
    })
  }, [recipeTab])

  useLayoutEffect(() => {
    updateTabIndicator()
  }, [updateTabIndicator])

  useEffect(() => {
    const bar = tabBarRef.current
    if (!bar) return
    const ro = new ResizeObserver(() => updateTabIndicator())
    ro.observe(bar)
    window.addEventListener('resize', updateTabIndicator)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', updateTabIndicator)
    }
  }, [updateTabIndicator])

  const edgeBack = useSwipeable({
    onSwipedRight: e => {
      if (e.initial[0] > EDGE_BACK_PX) return
      if (e.absX < MIN_BACK_SWIPE_PX || e.absX < e.absY) return
      onBack()
    },
    onSwipedLeft: e => {
      const w = window.innerWidth
      if (e.initial[0] < w - EDGE_BACK_PX) return
      if (e.absX < MIN_BACK_SWIPE_PX || e.absX < e.absY) return
      onBack()
    },
    trackMouse: false,
    delta: 24
  })

  const tabSwipe = useSwipeable({
    onSwipedLeft: e => {
      if (!isSplit) return
      if (e.absX < MIN_TAB_SWIPE_PX || e.absX < e.absY) return
      if (recipeTab === 'ingredients') setRecipeTab('directions')
    },
    onSwipedRight: e => {
      if (!isSplit) return
      if (e.absX < MIN_TAB_SWIPE_PX || e.absX < e.absY) return
      if (recipeTab === 'directions') setRecipeTab('ingredients')
    },
    trackMouse: false,
    delta: 24
  })

  useEffect(() => {
    const hero = heroRef.current
    if (!hero) return

    const TOOLBAR_SCROLL_PX = 12

    const onScroll = () => {
      const y = window.scrollY
      setToolbarScrolled(y > TOOLBAR_SCROLL_PX)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div className='recipe-page' {...edgeBack}>
      <div
        className={`recipe-page__toolbar-wrap${toolbarScrolled ? ' recipe-page__toolbar-wrap--scrolled' : ''}`}
      >
        <div className='recipe-page__toolbar'>
          <div className='recipe-page__toolbar-start'>
            <button
              type='button'
              onClick={onBack}
              className='recipe-page__back'
            >
              <ArrowRight size={24} strokeWidth={2} />
            </button>
            {toolbarScrolled && (
              <div className='recipe-page__toolbar-title' title={recipe.title}>
                {recipe.title}
              </div>
            )}
          </div>
          <div
            className={`recipe-page__toolbar-center${toolbarScrolled && doneCount > 0 ? ' recipe-page__toolbar-center--stacked' : ''}`}
            dir='rtl'
          >
            {!toolbarScrolled && doneCount > 0 && (
              <div className='recipe-page__progress-wrap'>
                <div className='recipe-page__progress-track'>
                  <div
                    className='recipe-page__progress-fill'
                    style={{ width: `${progress * 100}%` }}
                  />
                </div>
                <span className='recipe-page__progress-label'>
                  {doneCount}/{totalSteps}
                </span>
              </div>
            )}
          </div>
          <div className='recipe-page__toolbar-end' aria-hidden='true' />
        </div>
        <div className='recipe-page__toolbar-bottom'>
          {toolbarScrolled && doneCount > 0 && (
            <div className='recipe-page__long-progress-wrap'>
              <div className='recipe-page__long-progress-track'>
                <div
                  className='recipe-page__progress-fill'
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
              <span className='recipe-page__progress-label'>
                {doneCount}/{totalSteps}
              </span>
            </div>
          )}
        </div>
      </div>
      <div ref={heroRef} className='recipe-page__hero'>
        <div className='recipe-page__title-wrap'>
          <div className='recipe-page__title'>
            {showDriveLink ? (
              <a
                className='recipe-page__title-link'
                href={driveFileUrl(recipe.id)}
                target='_blank'
                rel='noopener noreferrer'
                title='Edit in Google Docs'
              >
                {recipe.title}
              </a>
            ) : (
              recipe.title
            )}
          </div>
          <div className='recipe-page__tags'>
            {recipeCategoryList(recipe).map((c, i) => (
              <span
                key={`${c}-${i}`}
                className={`recipe-page__tag${i === 0 ? ' recipe-page__tag--primary' : ' recipe-page__tag--muted'}`}
              >
                {c}
              </span>
            ))}
            {recipe.tags.map(t => (
              <span
                key={t}
                className='recipe-page__tag recipe-page__tag--muted'
              >
                {t}
              </span>
            ))}
          </div>
        </div>
        <div className='recipe-page__scale'>
          <button
            type='button'
            className='recipe-page__scale-btn'
            onClick={() => setScale(s => s + 0.5)}
          >
            +
          </button>
          <span className='recipe-page__scale-value'>
            <span>×</span>
            <span className='recipe-page__scale-value-amount'>
              {fmtAmt(1, scale)}
            </span>
          </span>
          <button
            type='button'
            className='recipe-page__scale-btn'
            onClick={() => setScale(s => Math.max(0.5, s - 0.5))}
          >
            −
          </button>
        </div>

        {(recipe.note ?? '').trim() ? (
          <span className='recipe-page__note'>{recipe.note}</span>
        ) : null}

        {/* <div className='recipe-page__layout-wrap'>
            <span
              className='recipe-page__layout-label'
              id='recipe-layout-label'
            >
              תצוגה:
            </span>
            <div
              className='recipe-page__tab-bar recipe-page__tab-bar--layout'
              role='tablist'
              aria-labelledby='recipe-layout-label'
            >
              <button
                type='button'
                role='tab'
                id='recipe-layout-combined'
                aria-selected={recipeLayout === 'combined'}
                aria-controls='recipe-panels'
                className={`recipe-page__tab${recipeLayout === 'combined' ? ' recipe-page__tab--active' : ''}`}
                onClick={() => setRecipeLayout('combined')}
              >
                ביחד
              </button>
              <button
                type='button'
                role='tab'
                id='recipe-layout-split'
                aria-selected={recipeLayout === 'split'}
                aria-controls='recipe-panels'
                className={`recipe-page__tab${recipeLayout === 'split' ? ' recipe-page__tab--active' : ''}`}
                onClick={() => setRecipeLayout('split')}
              >
                טאבים
              </button>
            </div>
          </div> */}
      </div>
      <div className='recipe-page__content' dir='rtl' {...tabSwipe}>
        {isSplit && (
          <div
            ref={tabBarRef}
            className='recipe-page__tab-bar recipe-page__tab-bar--content'
            role='tablist'
            aria-label='מצרכים והוראות'
          >
            <span
              className='recipe-page__tab-indicator'
              aria-hidden
              style={{
                left: tabIndicator.left,
                width: tabIndicator.width
              }}
            />
            <button
              ref={tabIngredientsRef}
              type='button'
              role='tab'
              id='recipe-tab-ingredients'
              aria-selected={recipeTab === 'ingredients'}
              aria-controls='recipe-panel-ingredients'
              className={`recipe-page__tab${recipeTab === 'ingredients' ? ' recipe-page__tab--active' : ''}`}
              onClick={() => setRecipeTab('ingredients')}
            >
              מצרכים
            </button>
            <button
              ref={tabDirectionsRef}
              type='button'
              role='tab'
              id='recipe-tab-directions'
              aria-selected={recipeTab === 'directions'}
              aria-controls='recipe-panel-directions'
              className={`recipe-page__tab${recipeTab === 'directions' ? ' recipe-page__tab--active' : ''}`}
              onClick={() => setRecipeTab('directions')}
            >
              הוראות
            </button>
          </div>
        )}

        <div id='recipe-panels'>
          <div
            className='recipe-page__card recipe-page__card--block'
            id='recipe-panel-ingredients'
            role={isSplit ? 'tabpanel' : 'region'}
            aria-labelledby={
              isSplit ? 'recipe-tab-ingredients' : 'recipe-heading-ingredients'
            }
            hidden={isSplit ? !showIngredients : undefined}
          >
            <div className='recipe-page__block-header'>
              <div className='recipe-heading-ingredients'>
                מצרכים
                {checkedIngCount > 0 && (
                  <span className='recipe-page__count'>
                    {checkedIngCount}/{recipe.ingredients.length}
                  </span>
                )}
              </div>
              {checkedIngCount > 0 && (
                <button
                  type='button'
                  className='recipe-page__reset'
                  onClick={() => setCheckedIngs({})}
                >
                  <RotateCcw size={12} /> איפוס
                </button>
              )}
            </div>
            <div className='recipe-page__ing-blocks'>
              {ingredientBlocks.map((block, blockIdx) => (
                <div
                  key={`ing-block-${blockIdx}`}
                  className='recipe-page__ing-block'
                >
                  {block.title != null && String(block.title).trim() !== '' && (
                    <div className='recipe-page__ing-section-title'>
                      {block.title}
                    </div>
                  )}
                  <div className='recipe-page__ing-list'>
                    {block.ingredients.map(ing => {
                      const isChecked = checkedIngs[ing.id]
                      return (
                        <div
                          key={ing.id}
                          onClick={() => toggleIngredientChecked(ing.id)}
                          className={`recipe-page__ing${isChecked ? ' recipe-page__ing--checked' : ''}`}
                        >
                          <div className='recipe-page__ing-label'>
                            <div
                              className={`recipe-page__ing-check${isChecked ? ' recipe-page__ing-check--on' : ''}`}
                            >
                              {isChecked && (
                                <img
                                  src={checkIcon}
                                  alt='checkmark'
                                  className='recipe-page__ing-check-icon'
                                />
                              )}
                            </div>
                            <span
                              className={`recipe-page__ing-name${isChecked ? ' recipe-page__ing-name--checked' : ''}`}
                            >
                              {ing.name}
                            </span>
                          </div>
                          {(ing.amount > 0 || ing.unit) && (
                            <span
                              className={`recipe-page__ing-amt${isChecked ? ' recipe-page__ing-amt--checked' : ''}`}
                            >
                              {ing.amount > 0 && (
                                <>
                                  <span className='recipe-page__ing-amt-amount'>
                                    {fmtAmt(ing.amount, scale)}
                                  </span>{' '}
                                </>
                              )}
                              {ing.unit}
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            className='recipe-page__steps'
            id='recipe-panel-directions'
            role={isSplit ? 'tabpanel' : 'region'}
            aria-labelledby={
              isSplit ? 'recipe-tab-directions' : 'recipe-heading-directions'
            }
            hidden={isSplit ? !showDirections : undefined}
          >
            <div className='recipe-page__block-header'>
              <div className='recipe-heading-directions'>הוראות הכנה</div>
              {doneCount > 0 && (
                <button
                  type='button'
                  className='recipe-page__reset'
                  onClick={() => {
                    setDone({})
                    setRecipeDoneDismissed(false)
                  }}
                >
                  <RotateCcw size={12} /> איפוס
                </button>
              )}
            </div>
            <div className='recipe-page__steps-list'>
              {recipe.sections.map((sec, secIdx) => {
                const showSectionHeading =
                  recipe.sections.length > 1 &&
                  !(secIdx === 0 && sec.title === 'הכנה')
                const headingText = sec.title && sec.title.trim()
                return (
                  <Section
                    key={`sec-${secIdx}`}
                    showHeading={showSectionHeading}
                    headingText={headingText}
                    secIndex={secIdx}
                  >
                    {sec.steps.map(step => (
                      <Step
                        key={step.id}
                        step={step}
                        recipeId={recipe.id}
                        recipeTitle={recipe.title}
                        displayNumber={secIdx + 1}
                        isDone={!!done[step.id]}
                        onToggleStep={toggleStepDone}
                        ingredients={recipe.ingredients}
                        scale={scale}
                      />
                    ))}
                  </Section>
                )
              })}
            </div>
          </div>
        </div>
      </div>
      {progress === 1 && !recipeDoneDismissed && (
        <RecipeDone onClose={() => setRecipeDoneDismissed(true)} />
      )}
    </div>
  )
}
