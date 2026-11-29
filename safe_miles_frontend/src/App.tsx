import { BrowserRouter, Route, Routes } from 'react-router-dom'

import GuestRoute from './components/GuestRoute'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import DashboardLayout from './layouts/DashboardLayout'
import MainLayout from './layouts/MainLayout'
import Dashboard from './pages/Dashboard'
import FindRide from './pages/FindRide'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import OfferRide from './pages/OfferRide'
import Profile from './pages/Profile'
import Register from './pages/Register'
import RideRequests from './pages/RideRequests'
import Welcome from './pages/Welcome'

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<MainLayout />}>
                <Route path="/" element={<Welcome />} />
                <Route element={<GuestRoute />}>
                  <Route path="/login" element={<Login />} />
                  <Route path="/register" element={<Register />} />
                </Route>
                <Route path="*" element={<NotFound />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route element={<DashboardLayout />}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/rides" element={<FindRide />} />
                  <Route path="/rides/offer" element={<OfferRide />} />
                  <Route path="/rides/requests" element={<RideRequests />} />
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  )
}
