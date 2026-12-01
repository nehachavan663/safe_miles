import axios from 'axios'

import type { CsrfResponse } from '../types'

const CSRF_HEADER = 'X-CSRF-Token'
const UNSAFE_METHODS = new Set(['post', 'put', 'patch', 'delete'])

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15_000,
})

function fetchCsrfToken(): Promise<string> {
  const match = document.cookie.match(/(?:^|; )safe_miles_csrf=([^;]+)/)
  if (match) {
    return Promise.resolve(decodeURIComponent(match[1]))
  }
  console.log('FETCH CSRF START')
  return fetch('/api/v1/auth/csrf', { credentials: 'include' })
    .then((response) => response.json())
    .then((data) => { console.log('FETCH CSRF DONE'); return data.csrf_token })
}

api.interceptors.request.use(async (config) => {
  console.log('INTERCEPTOR', config.method, config.url)
  const method = (config.method ?? 'get').toLowerCase()

  if (UNSAFE_METHODS.has(method)) {
    const token = await fetchCsrfToken()
    config.headers.set(CSRF_HEADER, token)
  }

  return config
})

export function getApiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (!axios.isAxiosError(error)) {
    return fallback
  }

  if (error.code === 'ECONNABORTED') {
    return 'The request timed out. Please try again.'
  }

  if (!error.response) {
    return 'Unable to reach Safe Miles. Check your connection and try again.'
  }

  const data: unknown = error.response.data

  if (typeof data === 'string' && data.trim()) {
    return data
  }

  if (data && typeof data === 'object') {
    const detail = (data as { detail?: unknown }).detail

    if (typeof detail === 'string') {
      return detail
    }

    if (Array.isArray(detail)) {
      const messages = detail
        .map((issue) => {
          if (typeof issue === 'string') {
            return issue
          }
          if (issue && typeof issue === 'object' && 'msg' in issue) {
            return String((issue as { msg: unknown }).msg)
          }
          return undefined
        })
        .filter((message): message is string => Boolean(message))
        .map((message) => message.replace(/^Value error,\s*/i, ''))

      if (messages.length > 0) {
        return messages.join(' ')
      }
    }

    const message = (data as { message?: unknown }).message
    if (typeof message === 'string') {
      return message
    }
  }

  if (error.response.status >= 500) {
    return 'Something went wrong on our side. Please try again shortly.'
  }

  return fallback
}

export function isUnauthorized(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 401
}
