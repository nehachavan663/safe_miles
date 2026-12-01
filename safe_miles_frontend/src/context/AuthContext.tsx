import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'

import {
  fetchCurrentUser,
  loginAccount,
  logoutAccount,
  registerAccount,
  updateCurrentUser,
} from '../services/auth'
import type {
  LoginPayload,
  RegisterPayload,
  UpdateProfilePayload,
  User,
} from '../types'
import { AuthContext } from './auth-context'
import type { AuthContextValue } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let isActive = true

    fetchCurrentUser()
      .then((currentUser) => {
        if (isActive) {
          setUser(currentUser)
        }
      })
      .catch(() => {
        if (isActive) {
          setUser(null)
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false)
        }
      })

    return () => {
      isActive = false
    }
  }, [])

  const login = useCallback(async (payload: LoginPayload) => {
    const currentUser = await loginAccount(payload)
    setUser(currentUser)
    return currentUser
  }, [])

  const register = useCallback(async (payload: RegisterPayload) => {
    return registerAccount(payload)
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutAccount()
    } finally {
      setUser(null)
    }
  }, [])

  const updateProfile = useCallback(async (payload: UpdateProfilePayload) => {
    console.log('AUTH updateProfile ENTRY')
    const updated = await updateCurrentUser(payload)
    console.log('AUTH updateProfile before', user?.gender, 'after', updated.gender, 'id', updated.id)
    setUser(updated)
    return updated
  }, [])

  const refreshUser = useCallback(async () => {
    const currentUser = await fetchCurrentUser()
    setUser(currentUser)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      login,
      register,
      logout,
      updateProfile,
      refreshUser,
    }),
    [user, isLoading, login, register, logout, updateProfile, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
