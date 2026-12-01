import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { useAuth } from '../hooks/useAuth'
import { hasPlatformAccess } from '../utils/access'
import { LoadingScreen } from './LoadingScreen'

export default function PlatformAccessRoute() {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <LoadingScreen />
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    )
  }

  if (!hasPlatformAccess(user)) {
    return <Navigate to="/restricted" replace />
  }

  return <Outlet />
}
