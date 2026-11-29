import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'

import { useAuth } from '../hooks/useAuth'
import { MenuIcon, XIcon } from './Icons'
import { Logo } from './Logo'
import ThemeToggle from './ThemeToggle'

function navLinkClass({ isActive }: { isActive: boolean }) {
  return `nav-link ${isActive ? 'nav-link-active' : ''}`.trim()
}

function mobileNavLinkClass({ isActive }: { isActive: boolean }) {
  return `mobile-nav-link ${isActive ? 'mobile-nav-link-active' : ''}`.trim()
}

export function Navbar() {
  const [isOpen, setIsOpen] = useState(false)
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const closeMenu = () => setIsOpen(false)

  async function handleLogout() {
    closeMenu()
    await logout()
    navigate('/')
  }

  return (
    <header className="site-header">
      <nav className="site-container site-nav" aria-label="Main navigation">
        <Link to="/" onClick={closeMenu} aria-label="Safe Miles home">
          <Logo />
        </Link>

        <div className="nav-links">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <a href="/#how-it-works" className="nav-link">
            How it works
          </a>
          <a href="/#safety" className="nav-link">
            Safety
          </a>
          <a href="/#about" className="nav-link">
            About
          </a>
          {user ? (
            <>
              <NavLink to="/dashboard" className={navLinkClass}>
                Dashboard
              </NavLink>
              <NavLink to="/profile" className={navLinkClass}>
                My Profile
              </NavLink>
            </>
          ) : null}
        </div>

        <div className="nav-actions">
          <ThemeToggle />
          <div className="nav-actions-desktop">
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="btn btn-secondary btn-sm"
              >
                Sign out
              </button>
            ) : (
              <>
                <NavLink to="/login" className="btn btn-ghost btn-sm">
                  Sign in
                </NavLink>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Get started
                </Link>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsOpen((open) => !open)}
            aria-label="Toggle navigation menu"
            aria-expanded={isOpen}
            aria-controls="mobile-navigation"
            className="icon-button mobile-menu-toggle"
          >
            {isOpen ? (
              <XIcon width={20} height={20} />
            ) : (
              <MenuIcon width={20} height={20} />
            )}
          </button>
        </div>
      </nav>

      {isOpen ? (
        <div id="mobile-navigation" className="mobile-nav">
          <div className="mobile-nav-list">
            <NavLink to="/" end onClick={closeMenu} className={mobileNavLinkClass}>
              Home
            </NavLink>
            <a
              href="/#how-it-works"
              onClick={closeMenu}
              className="mobile-nav-link"
            >
              How it works
            </a>
            <a href="/#safety" onClick={closeMenu} className="mobile-nav-link">
              Safety
            </a>
            <a href="/#about" onClick={closeMenu} className="mobile-nav-link">
              About
            </a>
            {user ? (
              <>
                <NavLink
                  to="/dashboard"
                  onClick={closeMenu}
                  className={mobileNavLinkClass}
                >
                  Dashboard
                </NavLink>
                <NavLink
                  to="/profile"
                  onClick={closeMenu}
                  className={mobileNavLinkClass}
                >
                  My Profile
                </NavLink>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn btn-secondary btn-block u-mt-2"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <NavLink
                  to="/login"
                  onClick={closeMenu}
                  className={mobileNavLinkClass}
                >
                  Sign in
                </NavLink>
                <Link
                  to="/register"
                  onClick={closeMenu}
                  className="btn btn-primary btn-block u-mt-2"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  )
}
