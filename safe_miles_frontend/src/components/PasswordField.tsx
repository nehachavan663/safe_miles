import { useState } from 'react'
import type { ComponentProps } from 'react'

import { EyeIcon, EyeOffIcon } from './Icons'
import { TextField } from './TextField'

type PasswordFieldProps = Omit<
  ComponentProps<typeof TextField>,
  'type' | 'endAdornment'
>

export function PasswordField(props: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false)

  return (
    <TextField
      {...props}
      type={isVisible ? 'text' : 'password'}
      endAdornment={
        <button
          type="button"
          onClick={() => setIsVisible((visible) => !visible)}
          aria-label={isVisible ? 'Hide password' : 'Show password'}
          title={isVisible ? 'Hide password' : 'Show password'}
          className="icon-button"
        >
          {isVisible ? (
            <EyeOffIcon width={16} height={16} />
          ) : (
            <EyeIcon width={16} height={16} />
          )}
        </button>
      }
    />
  )
}
