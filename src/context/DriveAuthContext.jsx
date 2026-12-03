import { createContext, useEffect, useMemo, useState, useCallback } from 'react'
import { useGoogleLogin } from '@react-oauth/google'
import {
  clearStoredAccessToken,
  getStoredAccessToken,
  storeAccessToken
} from '../lib/driveAuthStorage.js'
import { fetchDriveUserEmail } from '../lib/driveClient.js'
import { clearCachedRecipes } from '../lib/recipeCache.js'
import { clearAllProgress } from '../lib/recipeProgress.js'

export const DriveAuthContext = createContext({
  accessToken: null,
  userEmail: null,
  requestLogin: () => {},
  logout: () => {}
})

export function DriveAuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState(() => getStoredAccessToken())

  // Email is stored with the token it was read for, so a stale one is never shown.
  const [emailFor, setEmailFor] = useState({ token: null, email: null })
  const userEmail =
    accessToken && emailFor.token === accessToken ? emailFor.email : null

  useEffect(() => {
    if (!accessToken) return undefined
    let cancelled = false
    fetchDriveUserEmail(accessToken).then(email => {
      if (!cancelled) setEmailFor({ token: accessToken, email })
    })
    return () => {
      cancelled = true
    }
  }, [accessToken])

  const login = useGoogleLogin({
    // User must be invited on the Drive file/folder; this scope reads only what they can open in Drive.
    scope: 'https://www.googleapis.com/auth/drive.readonly',
    onSuccess: res => {
      storeAccessToken(res)
      setAccessToken(res.access_token)
    }
  })

  const requestLogin = useCallback(() => {
    login()
  }, [login])

  const logout = useCallback(() => {
    clearStoredAccessToken()
    clearCachedRecipes()
    clearAllProgress()
    setAccessToken(null)
  }, [])

  const value = useMemo(
    () => ({
      accessToken,
      userEmail,
      requestLogin,
      logout
    }),
    [accessToken, userEmail, requestLogin, logout]
  )

  return (
    <DriveAuthContext.Provider value={value}>
      {children}
    </DriveAuthContext.Provider>
  )
}
