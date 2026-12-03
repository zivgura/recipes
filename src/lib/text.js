import he from '../text/he.json'

/**
 * UI text, looked up by key from `src/text/he.json` ("timer.start"), with
 * `{name}` placeholders filled from `params`. Keeping every string in one
 * file makes copy easy to edit and a second language possible later.
 *
 * An unknown key returns the key itself, so a typo shows up on screen
 * instead of as a blank.
 *
 * @param {string} key dot path into the text file
 * @param {Record<string, string | number>} [params]
 * @returns {string}
 */
export function t(key, params) {
  const value = key.split('.').reduce((node, part) => node?.[part], he)
  if (typeof value !== 'string') return key
  if (!params) return value
  return value.replace(/\{(\w+)\}/g, (match, name) =>
    name in params ? String(params[name]) : match
  )
}
