import { describe, it, expect } from 'vitest'
import { findTimerPhrase, parseStepTimer } from './stepTimer.js'

describe('parseStepTimer', () => {
  it('reads a number of minutes', () => {
    expect(parseStepTimer('מבשלים 20 דקות על להבה נמוכה.')).toBe(1200)
    expect(parseStepTimer('מטגנים כ-5 דקות.')).toBe(300)
    expect(parseStepTimer('מטגנים כ 5 דקות.')).toBe(300)
    expect(parseStepTimer('אופים ב170 מעלות כ20 דקות, עד שמזהיב.')).toBe(1200)
  })

  it('reads hours, seconds and decimals', () => {
    expect(parseStepTimer('מבשלים 2 שעות.')).toBe(7200)
    expect(parseStepTimer('מבשלים 1.5 שעות.')).toBe(5400)
    expect(parseStepTimer('מערבבים 30 שניות.')).toBe(30)
  })

  it('reads a bare minute or hour, with or without a prefix', () => {
    expect(parseStepTimer('מוסיפים ירקות ומטגנים כדקה יחד.')).toBe(60)
    expect(parseStepTimer('מטגנים דקה.')).toBe(60)
    expect(parseStepTimer('משרים שעה.')).toBe(3600)
  })

  it('reads spoken fractions of an hour', () => {
    expect(parseStepTimer('מחכים חצי שעה.')).toBe(1800)
    expect(parseStepTimer('מחכים רבע שעה.')).toBe(900)
    expect(parseStepTimer('מחכים שעה וחצי.')).toBe(5400)
    expect(parseStepTimer('מחכים שעתיים.')).toBe(7200)
    expect(parseStepTimer('מקררים כחצי שעה.')).toBe(1800)
    expect(parseStepTimer('לקרר לכחצי שעה.')).toBe(1800)
    expect(parseStepTimer('טורפים כדקה וחצי.')).toBe(90)
    expect(parseStepTimer('מחכים דקתיים.')).toBe(120)
  })

  it('uses the shorter time of a range', () => {
    expect(parseStepTimer('מבשלים 30–40 דקות עד שהירקות רכים.')).toBe(1800)
    expect(parseStepTimer('מבשלים 5-7 דקות.')).toBe(300)
    expect(parseStepTimer('מטגנים כ 3-4 דקות מכל צד.')).toBe(180)
  })

  it('ignores "דקות" meaning thin, and temperatures', () => {
    expect(parseStepTimer('חותכים לפרוסות דקות.')).toBeNull()
    expect(parseStepTimer('מחממים תנור ל 200 מעלות.')).toBeNull()
  })

  it('gives no timer when there is no time, or two different times', () => {
    expect(parseStepTimer('טורפים את הביצים בקערה.')).toBeNull()
    expect(
      parseStepTimer('מטגנים דקה ואז מוסיפים מים ומבשלים 5 דקות.')
    ).toBeNull()
  })

  it('keeps one timer when the same time is mentioned twice', () => {
    expect(parseStepTimer('מבשלים 5 דקות, ואז עוד 5 דקות.')).toBe(300)
  })
})

describe('findTimerPhrase', () => {
  it('finds where the timer is written', () => {
    const text = 'משרים את הקינואה לפחות חצי שעה, שוטפים אותה.'
    const found = findTimerPhrase(text, 1800)
    expect(text.slice(found.start, found.end)).toBe('חצי שעה')
  })

  it('includes the whole range and its prefix', () => {
    const text = 'מבשלים כ 3-4 דקות מכל צד.'
    const found = findTimerPhrase(text, 180)
    expect(text.slice(found.start, found.end)).toBe('3-4 דקות')
    const prefixed = 'מקררים כחצי שעה.'
    const p = findTimerPhrase(prefixed, 1800)
    expect(prefixed.slice(p.start, p.end)).toBe('כחצי שעה')
  })

  it('returns null when the time is not in this text', () => {
    expect(findTimerPhrase('טורפים את הביצים.', 300)).toBeNull()
    expect(findTimerPhrase('מבשלים 10 דקות.', 300)).toBeNull()
  })
})
