import { Link } from 'react-router-dom'

import { useAuth } from '../hooks/useAuth'
import { Logo } from './Logo'

const currentYear = new Date().getFullYear()

export function Footer() {
  const { user } = useAuth()

  return (
    <footer className="site-footer">
      <div className="site-container footer-grid">
        <div className="footer-brand">
          <Logo />
          <p className="footer-description">
            A women-focused travel safety platform for secure accounts, private
            profiles, and safer journeys ahead.
          </p>
        </div>

        <div className="footer-links">
          <div>
            <p className="footer-column-title">Explore</p>
            <ul className="footer-link-list">
              <li>
                <Link to="/" className="footer-link">
                  Home
                </Link>
              </li>
              <li>
                <a href="/#how-it-works" className="footer-link">
                  How it works
                </a>
              </li>
              <li>
                <a href="/#safety" className="footer-link">
                  Safety features
                </a>
              </li>
              {user ? (
                <li>
                  <Link to="/dashboard" className="footer-link">
                    Dashboard
                  </Link>
                </li>
              ) : (
                <li>
                  <Link to="/register" className="footer-link">
                    Create account
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div>
            <p className="footer-column-title">Account</p>
            <ul className="footer-link-list">
              {user ? (
                <>
                  <li>
                    <Link to="/profile" className="footer-link">
                      My Profile
                    </Link>
                  </li>
                  <li>
                    <Link to="/rides" className="footer-link">
                      Find a Ride
                    </Link>
                  </li>
                </>
              ) : (
                <li>
                  <Link to="/login" className="footer-link">
                    Sign in
                  </Link>
                </li>
              )}
              <li>
                <span className="footer-link">Women-only matching is live</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="site-container footer-bottom">
        <p>&copy; {currentYear} Safe Miles. Every mile, more secure.</p>
        <p className="u-flex u-items-center u-gap-2">
          <span className="status-dot status-dot-success" />
          Secure accounts and private profiles
        </p>
      </div>
    </footer>
  )
}
