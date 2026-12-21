import { api } from './api'
import type {
  EmailChangePayload,
  MessageResponse,
  PasswordChangePayload,
  User,
  UserPreferences,
  UserPreferencesUpdate,
} from '../types'

export async function fetchUserPreferences(): Promise<UserPreferences> {
  const response = await api.get<UserPreferences>('/settings/preferences')
  return response.data
}

export async function updateUserPreferences(
  payload: UserPreferencesUpdate,
): Promise<UserPreferences> {
  const response = await api.put<UserPreferences>(
    '/settings/preferences',
    payload,
  )
  return response.data
}

export async function changeEmail(payload: EmailChangePayload): Promise<User> {
  const response = await api.put<User>('/users/me/email', payload)
  return response.data
}

export async function changePassword(
  payload: PasswordChangePayload,
): Promise<MessageResponse> {
  const response = await api.put<MessageResponse>('/users/me/password', payload)
  return response.data
}
