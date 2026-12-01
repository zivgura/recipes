import { recipeFromDocxArrayBuffer } from './docxRecipe.js'
import { DriveAccessError } from './driveErrors.js'

const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files'

/** Max concurrent file downloads, to stay friendly to Drive quotas / mobile networks. */
const DOWNLOAD_CONCURRENCY = 4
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
  const res = await fetch(`${DRIVE_FILES}${path}?${query}`, { headers })
  if (!res.ok) {
    const text = await res.text()
    throwDriveHttpError(res, text, context)
  }
  return res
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
 * Run `worker` over `items` with at most `limit` in flight; results keep input order.
 */
async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length)
  let next = 0
  async function run() {
    while (next < items.length) {
      const i = next++
      results[i] = await worker(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run))
  return results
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
 */
export async function loadRecipesFromDriveOAuthFolder(
  folderId,
  accessToken,
  depth = 0,
  seen = new Set()
) {
  seen.add(folderId)
  const { files, folders } = await listDocxFilesInFolder(folderId, accessToken)

  const recipes = await mapWithConcurrency(
    files,
    DOWNLOAD_CONCURRENCY,
    async f => {
      const buf = await fetchDriveFileBytes(f.id, { accessToken })
      return recipeFromDocxArrayBuffer(f.id, f.name || 'recipe.docx', buf)
    }
  )

  if (depth < MAX_FOLDER_DEPTH) {
    for (const folder of folders) {
      if (seen.has(folder.id)) continue
      const sub = await loadRecipesFromDriveOAuthFolder(
        folder.id,
        accessToken,
        depth + 1,
        seen
      )
      recipes.push(...sub.recipes)
    }
  }

  if (depth === 0) {
    driveLog('merged total recipes:', recipes.length)
  }
  return { recipes, tagEmoji: undefined }
}
