import { describe, it, expect } from 'vitest'
import {
  recipeCategoryList,
  deriveCategories,
  deriveTags,
  mergeTagEmoji,
  tagLabel
} from './recipeCatalog.js'

describe('recipeCategoryList', () => {
  it('prefers the categories array', () => {
    expect(
      recipeCategoryList({ category: 'x', categories: ['מרקים', 'תוספות'] })
    ).toEqual(['מרקים', 'תוספות'])
  })

  it('splits a comma-separated category and trims spaces', () => {
    expect(recipeCategoryList({ category: ' מרקים ,  תוספות ' })).toEqual([
      'מרקים',
      'תוספות'
    ])
  })

  it('defaults to כללי', () => {
    expect(recipeCategoryList({})).toEqual(['כללי'])
    expect(recipeCategoryList({ category: '  ' })).toEqual(['כללי'])
  })
})

describe('deriveCategories', () => {
  it('starts with הכל and lists known categories in a fixed order', () => {
    const recipes = [
      { category: 'תוספות' },
      { category: 'מנות עיקריות' },
      { category: 'מרקים' }
    ]
    expect(deriveCategories(recipes)).toEqual([
      'הכל',
      'מנות עיקריות',
      'מרקים',
      'תוספות'
    ])
  })

  it('appends unknown categories alphabetically, without duplicates', () => {
    const recipes = [
      { category: 'קינוחים' },
      { category: 'אסייתי' },
      { category: 'קינוחים' }
    ]
    expect(deriveCategories(recipes)).toEqual(['הכל', 'אסייתי', 'קינוחים'])
  })

  it('handles an empty list', () => {
    expect(deriveCategories([])).toEqual(['הכל'])
  })
})

describe('deriveTags', () => {
  it('orders known tags first, then the rest alphabetically', () => {
    const recipes = [{ tags: ['אירוח', 'חריף'] }, { tags: ['צהריים', 'בריא'] }]
    expect(deriveTags(recipes)).toEqual(['צהריים', 'אירוח', 'בריא', 'חריף'])
  })

  it('returns an empty list when nothing is tagged', () => {
    expect(deriveTags([{ tags: [] }])).toEqual([])
  })
})

describe('tag emoji', () => {
  it('lets file values override defaults', () => {
    expect(mergeTagEmoji({ חריף: '🌶️' }).חריף).toBe('🌶️')
  })

  it('works without file values', () => {
    expect(typeof mergeTagEmoji()).toBe('object')
  })

  it('prefixes the label with an emoji when known', () => {
    expect(tagLabel('חריף', { חריף: '🌶️' })).toBe('🌶️ חריף')
    expect(tagLabel('חריף', {})).toBe('חריף')
  })
})
