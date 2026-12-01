import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { LogOutIcon, MenuIcon, XIcon } from '../components/Icons'
import { Logo } from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import { useAuth } from '../hooks/useAuth'
import { hasPlatformAccess } from '../utils/access'
import { getFirstName, getInitials } from '../utils/format'
import { dashboardNavigation } from '../utils/navigation'
import type { DashboardNavItem } from '../utils/navigation'

export default function DashboardLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true,
  )
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const visibleNavigation = hasPlatformAccess(user)
    ? dashboardNavigation.filter(
        (item) => !item.adminOnly || user?.role === 'admin',
      )
    : dashboardNavigation.filter((item) => item.to === '/profile')

  const activeItem = visibleNavigation.find(
    (item) => item.available && item.to === location.pathname,
  )
  const pageTitle = activeItem?.label ?? 'Dashboard'
  const firstName = user ? getFirstName(user.full_name) : ''
  const initials = user ? getInitials(user.full_name) : 'SM'

  const closeSidebar = () => setIsSidebarOpen(false)

  function renderNavItem(item: DashboardNavItem) {
    const Icon = item.icon

    if (!item.available || !item.to) {
      return (
        <div
          key={item.label}
          aria-disabled="true"
          className="sidebar-disabled"
        >
          <span className="u-flex u-items-center u-gap-3">
            <Icon width={18} height={18} />
            {item.label}
          </span>
          <span className="badge badge-neutral">Coming soon</span>
        </div>
      )
    }

    return (
      <NavLink
        key={item.label}
        to={item.to}
        end={item.end}
        onClick={closeSidebar}
        className={({ isActive }) =>
          `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`.trim()
        }
      >
        <Icon width={18} height={18} />
        {item.label}
      </NavLink>
    )
  }

  useEffect(() => {
    document.body.classList.toggle('no-scroll', isSidebarOpen)
    return () => document.body.classList.remove('no-scroll')
  }, [isSidebarOpen])

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return

    const query = window.matchMedia('(min-width: 1024px)')
    const syncViewport = () => setIsDesktop(query.matches)

    syncViewport()
    query.addEventListener('change', syncViewport)
    return () => query.removeEventListener('change', syncViewport)
  }, [])

  async function handleLogout() {
    closeSidebar()
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="dashboard-shell">
      {isSidebarOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={closeSidebar}
          className="drawer-overlay"
        />
      ) : null}

      <aside
        className={`dashboard-sidebar ${isSidebarOpen ? 'is-open' : ''}`.trim()}
        aria-label="Dashboard navigation"
        inert={!isDesktop && !isSidebarOpen}
      >
        <div className="sidebar-header">
          <Link to="/dashboard" onClick={closeSidebar}>
            <Logo />
          </Link>
          <button
            type="button"
            onClick={closeSidebar}
            aria-label="Close navigation"
            className="icon-button sidebar-close"
          >
            <XIcon width={18} height={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Workspace">
          <p className="sidebar-section-label">Workspace</p>
          <div>{visibleNavigation.map(renderNavItem)}</div>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="avatar avatar-sm">{initials}</span>
            <div className="sidebar-user-copy">
              <p className="sidebar-user-name">{user?.full_name}</p>
              <p className="sidebar-user-handle">@{user?.username}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="icon-button"
            >
              <LogOutIcon width={18} height={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-header">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            aria-label="Open navigation"
            className="icon-button dashboard-menu-toggle"
          >
            <MenuIcon width={20} height={20} />
          </button>

          <div className="dashboard-header-copy">
            <p className="dashboard-header-title">{pageTitle}</p>
            <p className="dashboard-header-subtitle">
              Welcome back, {firstName}
            </p>
          </div>

          <ThemeToggle />

          <Link to="/profile" className="quick-action">
            <span className="avatar avatar-sm">{initials}</span>
            <span className="u-hidden u-md-flex">{firstName}</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="btn btn-ghost btn-sm u-hidden u-md-flex"
          >
            <LogOutIcon width={16} height={16} />
            Sign out
          </button>
        </header>

        <main className="dashboard-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
