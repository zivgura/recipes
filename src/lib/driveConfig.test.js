import { describe, it, expect } from 'vitest'
import { canSeeDriveLink, driveFileUrl } from './driveConfig.js'

describe('canSeeDriveLink', () => {
  it('is true only for the owner account (case-insensitive)', () => {
    expect(canSeeDriveLink('zivgura6@gmail.com')).toBe(true)
    expect(canSeeDriveLink(' ZivGura6@Gmail.com ')).toBe(true)
    expect(canSeeDriveLink('someone@gmail.com')).toBe(false)
    expect(canSeeDriveLink(null)).toBe(false)
    expect(canSeeDriveLink(undefined)).toBe(false)
  })
})

describe('driveFileUrl', () => {
  it('links to the Docs editor as the owner account', () => {
    expect(driveFileUrl('abc123')).toBe(
      'https://docs.google.com/document/d/abc123/edit?authuser=zivgura6%40gmail.com'
    )
  })
})
