import { Link } from 'react-router-dom'

import { ArrowRightIcon, MapPinIcon } from '../components/Icons'

export default function NotFound() {
  return (
    <section className="section">
      <div className="site-container">
        <div className="empty-state">
          <span className="empty-state-icon">
            <MapPinIcon width={26} height={26} />
          </span>
          <p className="page-eyebrow">404</p>
          <h1 className="empty-state-title">This route is off the map</h1>
          <p className="empty-state-description">
            The page you are looking for does not exist or has moved.
          </p>
          <Link to="/" className="btn btn-primary u-mt-2">
            Back to home
            <ArrowRightIcon width={16} height={16} />
          </Link>
        </div>
      </div>
    </section>
  )
}
