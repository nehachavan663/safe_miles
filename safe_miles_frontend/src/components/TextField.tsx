import type { InputHTMLAttributes, ReactNode } from 'react'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  error?: string
  hint?: string
  endAdornment?: ReactNode
  containerClassName?: string
}

export function TextField({
  id,
  label,
  error,
  hint,
  endAdornment,
  className = '',
  containerClassName = '',
  ...props
}: TextFieldProps) {
  const describedBy = error
    ? `${id}-error`
    : hint
      ? `${id}-hint`
      : undefined

  return (
    <div className={`field ${containerClassName}`.trim()}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="field-control">
        <input
          {...props}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`field-input ${error ? 'has-error' : ''} ${
            endAdornment ? 'has-adornment' : ''
          } ${className}`.trim()}
        />
        {endAdornment ? (
          <div className="field-adornment">{endAdornment}</div>
        ) : null}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="field-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
