import { api } from './api'
import type {
  LoginPayload,
  RegisterPayload,
  UpdateProfilePayload,
  User,
} from '../types'

export async function registerAccount(payload: RegisterPayload): Promise<User> {
  const response = await api.post<User>('/auth/register', payload)
  return response.data
}

export async function loginAccount(payload: LoginPayload): Promise<User> {
  const response = await api.post<User>('/auth/login', payload)
  return response.data
}

export async function logoutAccount(): Promise<void> {
  await api.post('/auth/logout')
}

export async function fetchCurrentUser(): Promise<User> {
  const response = await api.get<User>('/auth/me')
  return response.data
}

export async function updateCurrentUser(
  payload: UpdateProfilePayload,
): Promise<User> {
  const response = await api.put<User>('/users/me', payload)
  return response.data
}
