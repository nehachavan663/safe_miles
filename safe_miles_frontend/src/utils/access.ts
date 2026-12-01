import type { User } from '../types'

export function hasPlatformAccess(user: User | null | undefined): boolean {
  if (user?.role === 'admin') {
    return true
  }
  return (user?.gender ?? '').trim().toLowerCase() === 'woman'
}
