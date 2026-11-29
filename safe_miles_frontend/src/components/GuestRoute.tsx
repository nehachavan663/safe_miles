import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../hooks/useAuth'
import { LoadingScreen } from './LoadingScreen'

export default function GuestRoute() {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return <LoadingScreen label="Checking your session…" />
  }

  if (user) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}
