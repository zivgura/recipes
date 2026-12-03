import { describe, it, expect } from 'vitest'
import he from '../text/he.json'
import { t } from './text.js'

// Every file in src, as text, to check that the keys used in code exist.
const sources = import.meta.glob('../**/*.{js,jsx}', {
  query: '?raw',
  import: 'default',
  eager: true
})

const leafKeys = (node, path = []) =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [[...path, key].join('.')]
      : leafKeys(value, [...path, key])
  )

describe('t', () => {
  it('looks up a string by dot path', () => {
    expect(t('timer.start')).toBe(he.timer.start)
  })

  it('fills {placeholders}', () => {
    expect(t('timer.stepLabel', { recipe: 'קינואה', number: 2 })).toBe(
      'קינואה · שלב 2'
    )
  })

  it('leaves an unknown placeholder as written', () => {
    expect(t('timer.stepLabel', { recipe: 'קינואה' })).toBe(
      'קינואה · שלב {number}'
    )
  })

  it('returns the key for a missing string', () => {
    expect(t('timer.nope')).toBe('timer.nope')
    expect(t('timer')).toBe('timer')
  })
})

describe('the text file', () => {
  it('has only non-empty strings', () => {
    for (const key of leafKeys(he)) expect(t(key).trim()).not.toBe('')
  })

  it('has every key the code asks for', () => {
    const used = new Set()
    for (const [file, code] of Object.entries(sources)) {
      if (file.endsWith('.test.js')) continue
      for (const [, key] of code.matchAll(/\bt\(\s*'([\w.]+)'/g)) used.add(key)
    }
    expect(used.size).toBeGreaterThan(0)
    for (const key of used) expect(t(key), key).not.toBe(key)
  })

  it('has no key that nothing uses', () => {
    const code = Object.entries(sources)
      .filter(([file]) => !file.endsWith('.test.js'))
      .map(([, text]) => text)
      .join('\n')
    const unused = leafKeys(he).filter(key => !code.includes(`'${key}'`))
    expect(unused).toEqual([])
  })
})
