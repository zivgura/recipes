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
  it('links to the Drive file viewer', () => {
    expect(driveFileUrl('abc123')).toBe(
      'https://drive.google.com/file/d/abc123/view'
    )
  })
})
