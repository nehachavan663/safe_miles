import { Link } from 'react-router-dom'

import {
  ArrowRightIcon,
  BellIcon,
  CarIcon,
  CheckIcon,
  LockIcon,
  MapPinIcon,
  RouteIcon,
  ShieldIcon,
  SparklesIcon,
  UsersIcon,
} from '../components/Icons'
import { useAuth } from '../hooks/useAuth'

const features = [
  {
    icon: CarIcon,
    title: 'Women-only ride discovery',
    description:
      'Browse upcoming women-only rides or publish your own journey from your dashboard.',
    badge: 'Available now',
    badgeClass: 'badge-live',
  },
  {
    icon: UsersIcon,
    title: 'Women-only ride matching',
    description:
      'Match with women drivers and co-travellers travelling in your direction.',
    badge: 'Coming soon',
    badgeClass: 'badge-soon',
  },
  {
    icon: RouteIcon,
    title: 'Route compatibility',
    description:
      'Compare routes, departure times and preferences before confirming a journey.',
    badge: 'Coming soon',
    badgeClass: 'badge-soon',
  },
  {
    icon: LockIcon,
    title: 'Privacy-aware connections',
    description:
      'Share only the details you choose with the people you choose.',
    badge: 'Coming soon',
    badgeClass: 'badge-soon',
  },
  {
    icon: BellIcon,
    title: 'Trusted-contact support',
    description:
      'Keep your personal safety circle one tap away on every journey.',
    badge: 'Coming soon',
    badgeClass: 'badge-soon',
  },
]

const steps = [
  {
    title: 'Create your account',
    description:
      'Register with your name, username and email using secure Argon2-hashed credentials.',
  },
  {
    title: 'Set up your profile',
    description:
      'Keep your profile details up to date from your private dashboard.',
  },
  {
    title: 'Find or offer a ride',
    description:
      'Browse women-only rides or publish your own journey from your dashboard.',
  },
]

const principles = [
  {
    icon: LockIcon,
    title: 'Private by design',
    description:
      'Your account details stay inside your dashboard and are not shared publicly.',
  },
  {
    icon: ShieldIcon,
    title: 'Security first',
    description:
      'Passwords are protected with Argon2 hashing and sessions use HttpOnly cookies.',
  },
  {
    icon: UsersIcon,
    title: 'Built for women',
    description:
      'Upcoming matching tools are designed around women travelling with confidence.',
  },
]

export default function Welcome() {
  const { user } = useAuth()

  return (
    <div>
      <section className="hero">
        <div className="site-container hero-grid">
          <div className="hero-copy">
            <span className="hero-badge">
              <ShieldIcon width={16} height={16} />
              Women-first travel safety
            </span>

            <h1 className="hero-title">
              Every Mile,{' '}
              <span className="hero-title-accent">More Secure.</span>
            </h1>

            <p className="hero-description">
              Safe Miles is a women-first travel safety and smart ride-matching
              platform. Create a secure account and browse or offer women-only
              rides. Smart matching and safety tools are coming next.
            </p>

            <div className="hero-actions">
              {user ? (
                <Link to="/dashboard" className="btn btn-primary btn-lg">
                  Go to dashboard
                  <ArrowRightIcon width={17} height={17} />
                </Link>
              ) : (
                <>
                  <Link to="/register" className="btn btn-primary btn-lg">
                    Get started
                    <ArrowRightIcon width={17} height={17} />
                  </Link>
                  <Link to="/login" className="btn btn-secondary btn-lg">
                    Sign in
                  </Link>
                </>
              )}
            </div>

            <ul className="trust-list">
              {[
                'Secure Argon2 password hashing',
                'Private account dashboard',
                'Women-only rides available now',
                'Smart matching coming soon',
              ].map((item) => (
                <li key={item} className="trust-item">
                  <span className="trust-check">
                    <CheckIcon width={12} height={12} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="hero-card">
            <div className="hero-card-head">
              <span className="badge badge-primary">
                <SparklesIcon width={13} height={13} />
                Account overview
              </span>
              <ShieldIcon width={20} height={20} />
            </div>

            <h2 className="hero-card-title">Your Safe Miles account</h2>
            <p className="hero-card-description">
              What is available right now.
            </p>

            <ul className="account-list">
              {[
                {
                  label: 'Secure registration and sign-in',
                  done: true,
                  available: false,
                },
                {
                  label: 'Private profile management',
                  done: true,
                  available: false,
                },
                {
                  label: 'Women-only ride discovery',
                  done: false,
                  available: true,
                  hint: 'Available now',
                },
                {
                  label: 'Offer your own ride',
                  done: false,
                  available: true,
                  hint: 'Available now',
                },
                {
                  label: 'Women-only ride matching',
                  done: false,
                  available: false,
                  hint: 'Coming soon',
                },
              ].map((item) => (
                <li key={item.label} className="account-row">
                  <span className="account-label">
                    <span
                      className={`account-icon ${item.done || item.available ? 'is-live' : ''}`.trim()}
                    >
                      {item.done || item.available ? (
                        <CheckIcon width={13} height={13} />
                      ) : (
                        <LockIcon width={13} height={13} />
                      )}
                    </span>
                    {item.label}
                  </span>
                  <span
                    className={`badge ${
                      item.done
                        ? 'badge-live'
                        : item.available
                          ? 'badge-primary'
                          : 'badge-soon'
                    }`}
                  >
                    {item.done ? 'Live' : item.hint}
                  </span>
                </li>
              ))}
            </ul>

            <div className="hero-note">
              <MapPinIcon width={16} height={16} />
              Browse or offer women-only rides now. Smart matching, live tracking
              and trusted-contact tools are coming next.
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="safety">
        <div className="site-container">
          <div className="section-heading">
            <p className="section-eyebrow">Built for safer journeys</p>
            <h2 className="section-title">
              Safety features designed around women
            </h2>
            <p className="section-description">
              Explore available safety features and what is coming next, clearly
              marked so you always know what to expect.
            </p>
          </div>

          <div className="section-grid">
            {features.map((feature) => (
              <article key={feature.title} className="feature-card">
                <div className="feature-card-head">
                  <span className="feature-icon">
                    <feature.icon width={21} height={21} />
                  </span>
                  <span className={`badge ${feature.badgeClass}`}>
                    {feature.badge}
                  </span>
                </div>
                <h3 className="feature-title">{feature.title}</h3>
                <p className="feature-description">{feature.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-alt" id="how-it-works">
        <div className="site-container">
          <div className="page-header-row">
            <div>
              <p className="section-eyebrow">How it works</p>
              <h2 className="section-title">Start with a secure account</h2>
            </div>
            <Link
              to={user ? '/dashboard' : '/register'}
              className="btn btn-secondary"
            >
              {user ? 'Open dashboard' : 'Get started'}
              <ArrowRightIcon width={16} height={16} />
            </Link>
          </div>

          <ol className="step-grid">
            {steps.map((step, index) => (
              <li key={step.title} className="step-card">
                <span className="step-number">{index + 1}</span>
                <h3 className="step-title">{step.title}</h3>
                <p className="step-description">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section" id="about">
        <div className="site-container">
          <div className="section-heading">
            <p className="section-eyebrow">A safer foundation</p>
            <h2 className="section-title">Privacy and control from day one</h2>
          </div>

          <div className="value-grid">
            {principles.map((principle) => (
              <div key={principle.title} className="value-card">
                <span className="value-icon">
                  <principle.icon width={19} height={19} />
                </span>
                <div>
                  <h3 className="value-title">{principle.title}</h3>
                  <p className="value-description">{principle.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="site-container">
          <div className="cta-panel">
            <div>
              <span className="badge badge-primary">
                <RouteIcon width={13} height={13} />
                Your journey starts here
              </span>
              <h2 className="cta-title u-mt-4">
                Create your Safe Miles account
              </h2>
              <p className="cta-description">
                Join the platform today to browse or offer women-only rides, and
                be ready for smart matching when it launches.
              </p>
            </div>
            <div className="cta-actions">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="btn btn-primary btn-lg"
              >
                {user ? 'Go to dashboard' : 'Get started'}
                <ArrowRightIcon width={17} height={17} />
              </Link>
              {!user ? (
                <Link to="/login" className="btn btn-secondary btn-lg">
                  Sign in
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
