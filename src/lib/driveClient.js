import { recipeFromDocxArrayBuffer } from './docxRecipe.js'
import { DriveAccessError } from './driveErrors.js'

const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files'

/** Max concurrent file downloads (HTTP/2 multiplexes these over one connection). */
const DOWNLOAD_CONCURRENCY = 8
/** Retries for rate limiting (429) and transient server errors (5xx). */
const MAX_RETRIES = 3
/** Minimum gap between progress notifications while recipes stream in. */
const PROGRESS_INTERVAL_MS = 120
/** Subfolder levels followed below the root folder (guards against cycles/shortcuts). */
const MAX_FOLDER_DEPTH = 3

function driveLog(...args) {
  if (import.meta.env.DEV) console.log('[recipes/drive]', ...args)
}

function throwDriveHttpError(res, text, context) {
  if (res.status === 401) {
    throw new DriveAccessError(
      `${context}: ההתחברות פגה, יש להתחבר מחדש (401).`,
      {
        status: 401,
        code: 'UNAUTHENTICATED'
      }
    )
  }
  if (res.status === 403) {
    throw new DriveAccessError(
      `${context}: אין הרשאת צפייה ב-Google Drive (403).`,
      { status: 403, code: 'INSUFFICIENT_PERMISSION' }
    )
  }
  if (res.status === 404) {
    throw new DriveAccessError(
      `${context}: הקובץ או התיקייה לא נמצאו או אינם זמינים לחשבון (404).`,
      { status: 404, code: 'NOT_FOUND' }
    )
  }
  throw new Error(`${context} (${res.status}): ${text.slice(0, 200)}`)
}

/**
 * One authenticated Drive request. `auth` is either `{ accessToken }` (OAuth)
 * or `{ apiKey }` (public file).
 *
 * @param {string} path  appended to the files endpoint ('' or '/<id>')
 * @param {Record<string, string>} params
 * @param {{ accessToken?: string, apiKey?: string }} auth
 * @param {string} context  used in error messages
 */
async function driveFetch(path, params, auth, context) {
  const query = new URLSearchParams({ supportsAllDrives: 'true', ...params })
  const headers = {}
  if (auth.accessToken) headers.Authorization = `Bearer ${auth.accessToken}`
  else query.set('key', auth.apiKey)
  const url = `${DRIVE_FILES}${path}?${query}`
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers })
    if (res.ok) return res
    const transient = res.status === 429 || res.status >= 500
    if (transient && attempt < MAX_RETRIES) {
      const retryAfter = Number(res.headers.get('retry-after'))
      const wait = retryAfter > 0 ? retryAfter * 1000 : 400 * 2 ** attempt
      await new Promise(r => setTimeout(r, wait))
      continue
    }
    const text = await res.text()
    throwDriveHttpError(res, text, context)
  }
}

/**
 * Email of the signed-in Google user (works with the drive.readonly scope).
 * @param {string} accessToken
 * @returns {Promise<string | null>} null when it cannot be read
 */
export async function fetchDriveUserEmail(accessToken) {
  try {
    const res = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    )
    if (!res.ok) return null
    const data = await res.json()
    return data?.user?.emailAddress ?? null
  } catch {
    return null
  }
}

async function getDriveFileName(fileId, auth) {
  const res = await driveFetch(
    `/${encodeURIComponent(fileId)}`,
    { fields: 'name' },
    auth,
    'Drive files.get metadata'
  )
  const data = await res.json()
  return (data.name && String(data.name)) || 'recipe.docx'
}

async function fetchDriveFileBytes(fileId, auth) {
  const res = await driveFetch(
    `/${encodeURIComponent(fileId)}`,
    { alt: 'media' },
    auth,
    'Drive API'
  )
  return res.arrayBuffer()
}

async function loadSingleFile(fileId, auth, label) {
  const name = await getDriveFileName(fileId, auth)
  const buf = await fetchDriveFileBytes(fileId, auth)
  const recipe = await recipeFromDocxArrayBuffer(fileId, name, buf)
  driveLog(label, fileId, '→ recipe:', recipe.title)
  return { recipes: [recipe], tagEmoji: undefined }
}

const FOLDER_MIME = 'application/vnd.google-apps.folder'
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

/**
 * Direct children of the folder: `.docx` files and subfolders. Follows
 * `nextPageToken`, so folders with more than one page of files are complete.
 *
 * @param {string} folderId
 * @param {string} accessToken
 * @returns {Promise<{ files: { id: string, name: string }[], folders: { id: string, name: string }[] }>}
 */
export async function listDocxFilesInFolder(folderId, accessToken) {
  const files = []
  const folders = []
  let pageToken
  do {
    const params = {
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'nextPageToken,files(id,name,mimeType)',
      pageSize: '100',
      includeItemsFromAllDrives: 'true',
      corpora: 'allDrives'
    }
    if (pageToken) params.pageToken = pageToken
    const res = await driveFetch(
      '',
      params,
      { accessToken },
      'Drive files.list'
    )
    const data = await res.json()
    for (const f of data.files || []) {
      if (f.mimeType === DOCX_MIME) files.push(f)
      else if (f.mimeType === FOLDER_MIME) folders.push(f)
    }
    pageToken = data.nextPageToken
  } while (pageToken)
  return { files, folders }
}

/**
 * Limits how many async tasks run at once. Returns `run(fn)`, which resolves
 * with fn's result once it has had its turn.
 */
export function createLimiter(max) {
  let active = 0
  const queue = []
  const next = () => {
    while (active < max && queue.length) {
      const { fn, resolve, reject } = queue.shift()
      active++
      fn()
        .then(resolve, reject)
        .finally(() => {
          active--
          next()
        })
    }
  }
  return fn =>
    new Promise((resolve, reject) => {
      queue.push({ fn, resolve, reject })
      next()
    })
}

/** Lexicographic comparison of numeric arrays (listing-order sort keys). */
function compareKeys(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i] - b[i]
  }
  return a.length - b.length
}

/** One public .docx file (API key) → one recipe. */
export function loadRecipesFromDriveApiKey(fileId, apiKey) {
  return loadSingleFile(fileId, { apiKey }, 'api key file')
}

/** One shared .docx file (OAuth) → one recipe. */
export function loadRecipesFromDriveOAuthFile(fileId, accessToken) {
  return loadSingleFile(fileId, { accessToken }, 'single file')
}

/**
 * Folder of .docx files (OAuth) → merged into one list (filename → title each).
 * Subfolders are followed up to MAX_FOLDER_DEPTH levels.
 *
 * Everything runs concurrently: folders are listed as soon as they are found
 * and files are downloaded through one shared pool, so a subfolder never waits
 * for its siblings. The result keeps Drive's listing order (root files first,
 * then each subfolder in turn) no matter which download finishes first.
 *
 * @param {string} folderId
 * @param {string} accessToken
 * @param {{ onProgress?: (recipes: object[]) => void }} [options]
 *   `onProgress` receives the recipes loaded so far (in final order), at most
 *   every PROGRESS_INTERVAL_MS, so the UI can show them while the rest loads.
 */
export async function loadRecipesFromDriveOAuthFolder(
  folderId,
  accessToken,
  { onProgress } = {}
) {
  const limit = createLimiter(DOWNLOAD_CONCURRENCY)
  const seen = new Set()
  /** @type {{ key: number[], recipe: object }[]} */
  const loaded = []
  let failed = false
  let timer = null
  let lastNotify = 0

  const ordered = () =>
    loaded.sort((x, y) => compareKeys(x.key, y.key)).map(x => x.recipe)

  const notify = () => {
    if (!onProgress || timer || failed) return
    const wait = Math.max(0, lastNotify + PROGRESS_INTERVAL_MS - Date.now())
    timer = setTimeout(() => {
      timer = null
      lastNotify = Date.now()
      if (!failed) onProgress(ordered())
    }, wait)
  }

  async function walk(id, path, depth) {
    seen.add(id)
    const { files, folders } = await listDocxFilesInFolder(id, accessToken)
    const fileTasks = files.map((f, i) =>
      limit(async () => {
        if (failed) return
        const buf = await fetchDriveFileBytes(f.id, { accessToken })
        const recipe = await recipeFromDocxArrayBuffer(
          f.id,
          f.name || 'recipe.docx',
          buf
        )
        loaded.push({ key: [...path, 0, i], recipe })
        notify()
      })
    )
    const folderTasks =
      depth < MAX_FOLDER_DEPTH
        ? folders
            .filter(f => !seen.has(f.id))
            .map((f, k) => walk(f.id, [...path, 1, k], depth + 1))
        : []
    await Promise.all([...fileTasks, ...folderTasks])
  }

  try {
    await walk(folderId, [], 0)
  } catch (e) {
    failed = true
    throw e
  } finally {
    clearTimeout(timer)
  }
  const recipes = ordered()
  driveLog('merged total recipes:', recipes.length)
  return { recipes, tagEmoji: undefined }
}

/**
 * Starts downloading the .docx parser in the background (it is a separate
 * chunk) so it is already available when the first recipe arrives. Safe to
 * call repeatedly.
 */
export function preloadDocxParser() {
  import('mammoth').catch(() => {})
}
