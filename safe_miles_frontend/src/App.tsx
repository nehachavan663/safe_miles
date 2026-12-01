import { useMemo } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'

import GuestRoute from './components/GuestRoute'
import PlatformAccessRoute from './components/PlatformAccessRoute'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import DashboardLayout from './layouts/DashboardLayout'
import MainLayout from './layouts/MainLayout'
import Admin from './pages/Admin'
import Dashboard from './pages/Dashboard'
import FindRide from './pages/FindRide'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import Notifications from './pages/Notifications'
import OfferRide from './pages/OfferRide'
import Profile from './pages/Profile'
import Ratings from './pages/Ratings'
import Restricted from './pages/Restricted'
import Register from './pages/Register'
import RideRequests from './pages/RideRequests'
import SafetyCenter from './pages/SafetyCenter'
import SosEmergency from './pages/SosEmergency'
import TrustedContacts from './pages/TrustedContacts'
import Welcome from './pages/Welcome'

export default function App() {
  const router = useMemo(
    () =>
      createBrowserRouter([
        {
          element: <MainLayout />,
          children: [
            { path: '/', element: <Welcome /> },
            {
              element: <GuestRoute />,
              children: [
                { path: '/login', element: <Login /> },
                { path: '/register', element: <Register /> },
              ],
            },
            { path: '*', element: <NotFound /> },
          ],
        },
        {
          element: <ProtectedRoute />,
          children: [
            { path: '/restricted', element: <Restricted /> },
            {
              element: <DashboardLayout />,
              children: [{ path: '/profile', element: <Profile /> }],
            },
            {
              element: <PlatformAccessRoute />,
              children: [
                {
                  element: <DashboardLayout />,
                  children: [
                    { path: '/admin', element: <Admin /> },
                    { path: '/dashboard', element: <Dashboard /> },
                    { path: '/notifications', element: <Notifications /> },
                    { path: '/ratings', element: <Ratings /> },
                    { path: '/rides', element: <FindRide /> },
                    { path: '/rides/offer', element: <OfferRide /> },
                    { path: '/rides/requests', element: <RideRequests /> },
                    { path: '/safety', element: <SafetyCenter /> },
                    { path: '/safety/sos', element: <SosEmergency /> },
                    { path: '/trusted-contacts', element: <TrustedContacts /> },
                  ],
                },
              ],
            },
          ],
        },
      ]),
    [],
  )

  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
