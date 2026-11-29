import type { ReactNode } from 'react'

import { AlertCircleIcon, CheckIcon } from './Icons'

type AlertVariant = 'error' | 'success' | 'info'

interface AlertProps {
  variant?: AlertVariant
  title?: string
  children: ReactNode
}

export function Alert({ variant = 'info', title, children }: AlertProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`alert alert-${variant}`}
    >
      <span className="alert-icon" aria-hidden="true">
        {variant === 'success' ? (
          <CheckIcon width={16} height={16} />
        ) : (
          <AlertCircleIcon width={16} height={16} />
        )}
      </span>
      <div>
        {title ? <p className="alert-title">{title}</p> : null}
        <div className={title ? 'u-mt-2' : undefined}>{children}</div>
      </div>
    </div>
  )
}
