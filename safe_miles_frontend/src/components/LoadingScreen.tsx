export function LoadingScreen({ label = 'Loading your session…' }) {
  return (
    <div className="loading-screen">
      <div className="loading-screen-content">
        <span className="spinner spinner-lg"  aria-hidden="true" />
        <p className="loading-screen-text">{label}</p>
      </div>
    </div>

  )
}
