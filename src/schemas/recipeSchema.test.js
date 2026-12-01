import { describe, it, expect } from 'vitest'
import { RecipeSchema } from './recipeSchema.js'

const base = {
  id: 'r1',
  title: 'מרק',
  category: 'מרקים',
  tags: [],
  emoji: '🍲',
  cookTime: '30 דק׳',
  servings: 4,
  ingredients: [{ id: 'i1', name: 'מים', amount: 1, unit: 'ליטר' }],
  sections: [
    {
      title: '',
      steps: [{ id: 's1', text: 'מרתיחים', timer: 600, warning: null }]
    }
  ]
}

describe('RecipeSchema', () => {
  it('accepts a valid recipe and fills defaults', () => {
    const r = RecipeSchema.parse(base)
    expect(r.note).toBe('')
    expect(r.difficulty).toBe('')
    expect(r.categories).toEqual(['מרקים'])
  })

  it('derives categories from a comma-separated category', () => {
    const r = RecipeSchema.parse({ ...base, category: 'מרקים, תוספות ,מרקים' })
    expect(r.categories).toEqual(['מרקים', 'תוספות'])
    expect(r.category).toBe('מרקים')
  })

  it('falls back to כללי when no category is given', () => {
    const r = RecipeSchema.parse({ ...base, category: '' })
    expect(r.categories).toEqual(['כללי'])
  })

  it.each([undefined, null, 0, -2, 2.5, '4', NaN])(
    'turns invalid servings (%s) into null',
    servings => {
      expect(RecipeSchema.parse({ ...base, servings }).servings).toBeNull()
    }
  )

  it('rejects a recipe without a title', () => {
    const { title, ...rest } = base
    void title
    expect(() => RecipeSchema.parse(rest)).toThrow()
  })

  it('rejects malformed steps', () => {
    const bad = {
      ...base,
      sections: [{ title: '', steps: [{ id: 's1', text: 'x' }] }]
    }
    expect(() => RecipeSchema.parse(bad)).toThrow()
  })
})
