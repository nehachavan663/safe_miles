import { useState } from 'react'

import {
  CheckIcon,
  LockIcon,
  ShieldIcon,
  SparklesIcon,
} from './Icons'

export function WomenOnlyDeclaration({
  onContinue,
}: {
  onContinue: () => void
}) {
  const [isChecked, setIsChecked] = useState(false)
  const [error, setError] = useState('')

  function handleContinue() {
    if (!isChecked) {
      setError(
        'Please acknowledge the women-only travel declaration before continuing.',
      )
      return
    }

    setError('')
    onContinue()
  }

  return (
    <section className="auth-page" aria-labelledby="women-only-title">
      <div className="site-container auth-grid">
        <div className="auth-card">
          <div className="auth-header">
            <span className="auth-eyebrow">
              <SparklesIcon width={15} height={15} />
              Before you sign in
            </span>
            <h1 className="auth-title" id="women-only-title">
              Safe Miles – Women-Only Travel
            </h1>
            <p className="auth-description">
              Safe Miles is a platform designed exclusively for women to connect
              and travel together in a safer environment. By continuing, you
              acknowledge that this platform is intended for women only and
              agree to use it responsibly. Women-specific identity verification
              will be introduced in a future phase.
            </p>
          </div>

          <div className="form-stack">
            <div>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  className="checkbox-input"
                  checked={isChecked}
                  onChange={(event) => {
                    setIsChecked(event.target.checked)
                    if (event.target.checked) setError('')
                  }}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={
                    error ? 'women-only-acknowledgement-error' : undefined
                  }
                />
                <span>
                  I understand and acknowledge that Safe Miles is intended for
                  women-only travel.
                </span>
              </label>
              {error ? (
                <p
                  id="women-only-acknowledgement-error"
                  role="alert"
                  className="field-error"
                >
                  {error}
                </p>
              ) : null}
            </div>

            <button
              type="button"
              className="btn btn-primary btn-lg btn-block"
              onClick={handleContinue}
            >
              Continue to Login
            </button>
          </div>
        </div>

        <aside className="auth-aside">
          <ShieldIcon width={34} height={34} />
          <h2 className="auth-aside-title">An acknowledgement first</h2>
          <p className="auth-aside-text">
            This step records your understanding of the intended community for
            Safe Miles. It does not perform gender detection or identity
            verification.
          </p>
          <ul className="auth-list">
            {[
              'Acknowledgement is required before sign-in',
              'No gender information is collected or inferred',
              'Women-specific verification is planned for a future phase',
            ].map((item) => (
              <li key={item} className="auth-list-item">
                <span className="auth-list-check">
                  <CheckIcon width={13} height={13} />
                </span>
                {item}
              </li>
            ))}
          </ul>
          <div className="auth-note">
            <LockIcon width={16} height={16} className="u-mb-4" />
            Your account credentials remain protected by the existing secure
            sign-in flow.
          </div>
        </aside>
      </div>
    </section>
  )
}
