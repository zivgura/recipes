import { useState, useEffect, useContext, useCallback, useRef } from 'react'
import { ZodError } from 'zod'
import {
  mergeTagEmoji,
  deriveCategories,
  deriveTags
} from '../lib/recipeCatalog.js'
import {
  getDriveMode,
  getRecipesFileId,
  getRecipesFolderId
} from '../lib/driveConfig.js'
import {
  loadRecipesFromDriveApiKey,
  loadRecipesFromDriveOAuthFile,
  loadRecipesFromDriveOAuthFolder,
  preloadDocxParser
} from '../lib/driveClient.js'
import { DriveAccessError } from '../lib/driveErrors.js'
import { DriveAuthContext } from '../context/DriveAuthContext.jsx'
import {
  getStoredAccessToken,
  clearStoredAccessToken
} from '../lib/driveAuthStorage.js'
import { readCachedRecipes, writeCachedRecipes } from '../lib/recipeCache.js'

/** Loads recipes only from Google Drive (OAuth or API key). No embedded sample data. */
export function useRecipes() {
  const mode = getDriveMode()
  const { accessToken, requestLogin, logout } = useContext(DriveAuthContext)

  const [state, setState] = useState(() => {
    if (mode === 'oauth_incomplete') {
      return {
        status: 'error',
        recipes: [],
        tagEmoji: mergeTagEmoji(),
        recipesSource: null,
        error:
          'חסר מזהה קובץ או תיקייה ב-Google Drive. הוסיפו ל-.env את VITE_RECIPES_FILE_ID (קובץ .docx אחד) או VITE_RECIPES_FOLDER_ID (תיקייה עם קבצי .docx). בלי זה האפליקציה לא יכולה לטעון מתכונים מ-Drive.'
      }
    }
    if (mode === 'static') {
      return {
        status: 'error',
        recipes: [],
        tagEmoji: mergeTagEmoji(),
        recipesSource: null,
        error:
          'אין הגדרת Google Drive. הוסיפו ל-.env: (א) VITE_GOOGLE_CLIENT_ID + VITE_RECIPES_FILE_ID או VITE_RECIPES_FOLDER_ID לכניסה עם Google, או (ב) VITE_GOOGLE_API_KEY + VITE_RECIPES_FILE_ID לקובץ .docx ציבורי. המתכונים לא נטענים מקובץ מקומי באפליקציה.'
      }
    }

    // Cache-first: recipes open instantly (and offline) even when the Google
    // session token has expired. Logging out clears the cache.
    const cached = readCachedRecipes()
    if (cached && Array.isArray(cached.recipes)) {
      return {
        status: 'ready',
        recipes: cached.recipes,
        tagEmoji: mergeTagEmoji(cached.tagEmoji),
        recipesSource: 'cache',
        error: null
      }
    }

    if (mode === 'api_key') {
      return {
        status: 'loading',
        recipes: [],
        tagEmoji: mergeTagEmoji(),
        recipesSource: null,
        error: null
      }
    }
    const t = getStoredAccessToken()
    return {
      status: t ? 'loading' : 'needs_auth',
      recipes: [],
      tagEmoji: mergeTagEmoji(),
      recipesSource: null,
      error: null
    }
  })

  // When the app opened with cached recipes it shows them right away and does
  // not hit Drive until the user asks (sync button) or signs in/out. Refs are
  // only read inside effects/handlers, never during render.
  const startedFromCache = useRef(state.recipesSource === 'cache')
  const lastToken = useRef(accessToken)

  /**
   * Runs one Drive load and moves the state to ready / no_access / error.
   * Loaders may call `onProgress(recipes)` as recipes arrive; the list is then
   * shown right away (with `loadingMore` set) instead of after the last file.
   * @param {(onProgress: (recipes: unknown[]) => void) => Promise<{ recipes: unknown[], tagEmoji?: Record<string, string> }>} fetchRecipes
   */
  const runLoad = useCallback(async fetchRecipes => {
    let showedPartial = false
    const onProgress = recipes => {
      showedPartial = true
      setState(s => ({
        ...s,
        status: 'ready',
        recipes,
        recipesSource: 'network',
        loadingMore: true,
        partialError: null,
        error: null
      }))
    }
    try {
      // Starting from a promise chain means even a synchronous throw from the
      // loader is handled asynchronously (never setState inside the caller's effect).
      const { recipes, tagEmoji } = await Promise.resolve().then(() =>
        fetchRecipes(onProgress)
      )
      const merged = mergeTagEmoji(tagEmoji)
      setState({
        status: 'ready',
        recipes,
        tagEmoji: merged,
        recipesSource: 'network',
        loadingMore: false,
        partialError: null,
        error: null
      })
      writeCachedRecipes(recipes, merged)
    } catch (e) {
      if (e instanceof DriveAccessError && e.code === 'UNAUTHENTICATED') {
        // Token expired. Keep showing cached recipes (so cooking isn't
        // interrupted); the sync button will ask the user to sign in again.
        clearStoredAccessToken()
        setState(s =>
          s.recipes.length
            ? {
                ...s,
                status: 'ready',
                recipesSource: 'cache',
                loadingMore: false,
                error: null
              }
            : { ...s, status: 'needs_auth', error: null }
        )
        return
      }
      if (
        e instanceof DriveAccessError &&
        (e.code === 'INSUFFICIENT_PERMISSION' || e.code === 'NOT_FOUND')
      ) {
        setState({
          status: 'no_access',
          recipes: [],
          tagEmoji: mergeTagEmoji(),
          error: e.message
        })
        return
      }
      const msg =
        e instanceof ZodError
          ? `נתוני מתכון לא תקינים: ${e.issues[0]?.path?.join('.') || '?'} — ${e.issues[0]?.message}`
          : e instanceof Error
            ? e.message
            : String(e)
      // Some recipes were already on screen: keep them and offer a retry
      // instead of replacing the whole app with an error page.
      if (showedPartial) {
        setState(s => ({ ...s, loadingMore: false, partialError: msg }))
      } else {
        setState(s => ({ ...s, status: 'error', error: msg }))
      }
    }
  }, [])

  // api_key mode guarantees a file id and key; oauth mode a file or folder id
  // (see getDriveMode).
  const loadApiKey = useCallback(
    () =>
      runLoad(() =>
        loadRecipesFromDriveApiKey(
          getRecipesFileId(),
          import.meta.env.VITE_GOOGLE_API_KEY
        )
      ),
    [runLoad]
  )

  const loadOAuth = useCallback(
    token =>
      runLoad(onProgress => {
        const folderId = getRecipesFolderId()
        return folderId
          ? loadRecipesFromDriveOAuthFolder(folderId, token, { onProgress })
          : loadRecipesFromDriveOAuthFile(getRecipesFileId(), token)
      }),
    [runLoad]
  )

  // Fetch the .docx parser chunk now (e.g. while the user is on the login
  // page) so the first recipe isn't delayed by it. Skipped when the app opened
  // with cached recipes and may never need to parse anything.
  useEffect(() => {
    if (!startedFromCache.current && (mode === 'oauth' || mode === 'api_key')) {
      preloadDocxParser()
    }
  }, [mode])

  useEffect(() => {
    if (mode === 'static' || mode === 'oauth_incomplete') return

    const tokenChanged = lastToken.current !== accessToken
    lastToken.current = accessToken
    if (startedFromCache.current && !tokenChanged) return

    if (mode === 'api_key') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount; state is only set after the awaited request settles
      loadApiKey()
      return
    }
    if (mode === 'oauth') {
      const token = accessToken || getStoredAccessToken()
      // No token: the initial state (or handleLogout) already shows the login page.
      if (token) loadOAuth(token)
    }
  }, [mode, accessToken, loadApiKey, loadOAuth])

  const handleLogout = useCallback(() => {
    logout()
    if (mode === 'oauth') {
      setState({
        status: 'needs_auth',
        recipes: [],
        tagEmoji: mergeTagEmoji(),
        recipesSource: null,
        error: null
      })
    }
  }, [mode, logout])

  const hasRecipes = state.recipes.length > 0
  const retry = useCallback(() => {
    if (mode === 'oauth_incomplete') return
    const startLoading = () =>
      setState(s => ({
        ...s,
        status: 'loading',
        partialError: null,
        error: null
      }))
    if (mode === 'api_key') {
      startLoading()
      loadApiKey()
    } else if (mode === 'oauth') {
      // getStoredAccessToken() is expiry-aware, unlike the context value.
      const token = getStoredAccessToken()
      if (token) {
        startLoading()
        loadOAuth(token)
      } else if (hasRecipes)
        requestLogin() // keep showing cached recipes
      else setState(s => ({ ...s, status: 'needs_auth' }))
    }
  }, [mode, loadApiKey, loadOAuth, hasRecipes, requestLogin])

  const allCats = deriveCategories(state.recipes)
  const allTags = deriveTags(state.recipes)

  // Right after sign-in the effect starts loading; show the spinner meanwhile.
  const status =
    state.status === 'needs_auth' &&
    mode === 'oauth' &&
    accessToken &&
    getStoredAccessToken()
      ? 'loading'
      : state.status

  return {
    ...state,
    status,
    mode,
    allCats,
    allTags,
    requestLogin,
    retry,
    logout: handleLogout
  }
}
