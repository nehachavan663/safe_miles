import { Link, useNavigate } from 'react-router-dom'

import { Alert } from '../components/Alert'
import { LockIcon, ShieldIcon } from '../components/Icons'
import { Logo } from '../components/Logo'
import { useAuth } from '../hooks/useAuth'
import { WOMEN_ONLY_PLATFORM_MESSAGE } from '../utils/validation'

export default function Restricted() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <section className="auth-page">
      <div className="site-container auth-grid">
        <div className="auth-card">
          <div className="auth-header">
            <span className="auth-eyebrow">
              <LockIcon width={15} height={15} />
              Account access
            </span>
            <h1 className="auth-title">Access is restricted</h1>
            <p className="auth-description">
              {user?.gender
                ? 'Your current profile does not meet the eligibility requirements for Safe Miles.'
                : 'Add your gender to your profile before continuing.'}
            </p>
          </div>

          <div className="form-stack">
            <Alert variant="error" title="Women-only platform">
              {WOMEN_ONLY_PLATFORM_MESSAGE}
            </Alert>
            <p className="auth-aside-text">
              This decision is based only on the gender you declared in your
              profile. Safe Miles does not verify gender through identity
              documents, biometrics, or third-party checks.
            </p>
            <Link className="btn btn-primary btn-lg btn-block" to="/profile">
              Review profile
            </Link>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={handleSignOut}
            >
              Sign out
            </button>
          </div>
        </div>

        <aside className="auth-aside">
          <Logo />
          <span className="badge badge-primary">
            <ShieldIcon width={13} height={13} />
            Safety first
          </span>
          <h2 className="auth-aside-title">
            Access stays focused on eligible women riders.
          </h2>
          <p className="auth-aside-text">
            You can review your profile details or sign out. Existing rides and
            emergency alerts are not changed by this screen.
          </p>
        </aside>
      </div>
    </section>
  )
}
