import { ShieldIcon } from './Icons'

export function Logo() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <ShieldIcon width={20} height={20} />
      </span>
      <span className="brand-copy">
        <span className="brand-name">Safe Miles</span>
        <span className="brand-tagline">Every mile, more secure</span>
      </span>
    </span>
  )
}
