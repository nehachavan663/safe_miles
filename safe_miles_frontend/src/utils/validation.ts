export interface RegisterFormValues {
  fullName: string
  username: string
  email: string
  password: string
  confirmPassword: string
  gender: string
  acceptTerms: boolean
}

export interface LoginFormValues {
  email: string
  password: string
}

export type FieldErrors<T> = Partial<Record<keyof T, string>>

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const USERNAME_PATTERN = /^[a-z0-9_.]{3,30}$/i
const PHONE_PATTERN = /^\+?[0-9]{7,20}$/

export const WOMEN_ONLY_PLATFORM_MESSAGE =
  'Sorry, Safe Miles is currently available only to women.'

export const GENDER_OPTIONS = [
  { value: 'woman', label: 'Female' },
  { value: 'man', label: 'Male' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
]

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase()
}

export function normalizeFullName(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

export function validateRegistrationGender(value: string): string | undefined {
  if (!value) {
    return 'Select your gender.'
  }
  if (value !== 'woman') {
    return WOMEN_ONLY_PLATFORM_MESSAGE
  }
  return undefined
}

export function validateFullName(value: string): string | undefined {
  const normalized = normalizeFullName(value)
  if (normalized.length < 2) {
    return 'Enter your full name.'
  }
  if (normalized.length > 120) {
    return 'Full name must be 120 characters or fewer.'
  }
  if (!/[a-z]/i.test(normalized)) {
    return 'Full name must contain at least one letter.'
  }
  return undefined
}

export function validateUsername(value: string): string | undefined {
  const normalized = value.trim()
  if (!normalized) {
    return 'Choose a username.'
  }
  if (normalized.length < 3) {
    return 'Username must be at least 3 characters.'
  }
  if (normalized.length > 30) {
    return 'Username must be 30 characters or fewer.'
  }
  if (!USERNAME_PATTERN.test(normalized)) {
    return 'Use only letters, numbers, underscores and periods.'
  }
  return undefined
}

export function validatePhone(value: string): string | undefined {
  if (!value.trim()) {
    return undefined
  }
  const normalized = value.trim().replace(/[\s().-]/g, '')
  if (!PHONE_PATTERN.test(normalized)) {
    return 'Enter a valid phone number with 7-20 digits.'
  }
  return undefined
}

export function validateDateOfBirth(value: string): string | undefined {
  if (!value) {
    return undefined
  }

  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) {
    return 'Enter a valid date of birth.'
  }

  const today = new Date()
  if (date.getTime() > today.getTime()) {
    return 'Date of birth cannot be in the future.'
  }

  let age = today.getFullYear() - date.getFullYear()
  const monthDelta = today.getMonth() - date.getMonth()
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < date.getDate())) {
    age -= 1
  }

  if (age < 18) {
    return 'You must be at least 18 years old.'
  }
  if (age > 120) {
    return 'Enter a valid date of birth.'
  }

  return undefined
}

export function validateEmail(value: string): string | undefined {
  const normalized = value.trim()
  if (!normalized) {
    return 'Enter your email address.'
  }
  if (!EMAIL_PATTERN.test(normalized)) {
    return 'Enter a valid email address.'
  }
  return undefined
}

export function validatePassword(value: string): string | undefined {
  if (!value) {
    return 'Create a password.'
  }
  if (value.length < 8) {
    return 'Password must be at least 8 characters.'
  }
  if (value.length > 128) {
    return 'Password must be 128 characters or fewer.'
  }
  if (!/[a-z]/.test(value)) {
    return 'Password must include a lowercase letter.'
  }
  if (!/[A-Z]/.test(value)) {
    return 'Password must include an uppercase letter.'
  }
  if (!/\d/.test(value)) {
    return 'Password must include a number.'
  }
  if (!/[^A-Za-z0-9]/.test(value)) {
    return 'Password must include a special character.'
  }
  return undefined
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string,
): string | undefined {
  if (!confirmPassword) {
    return 'Confirm your password.'
  }
  if (password !== confirmPassword) {
    return 'Passwords do not match.'
  }
  return undefined
}

export function validateRegisterForm(
  values: RegisterFormValues,
): FieldErrors<RegisterFormValues> {
  const errors: FieldErrors<RegisterFormValues> = {}

  const fullNameError = validateFullName(values.fullName)
  if (fullNameError) errors.fullName = fullNameError

  const usernameError = validateUsername(values.username)
  if (usernameError) errors.username = usernameError

  const emailError = validateEmail(values.email)
  if (emailError) errors.email = emailError

  const passwordError = validatePassword(values.password)
  if (passwordError) errors.password = passwordError

  const confirmError = validateConfirmPassword(
    values.password,
    values.confirmPassword,
  )
  if (confirmError) errors.confirmPassword = confirmError

  const genderError = validateRegistrationGender(values.gender)
  if (genderError) errors.gender = genderError

  if (!values.acceptTerms) {
    errors.acceptTerms = 'Please accept the terms and privacy notice.'
  }

  return errors
}

export function validateLoginForm(
  values: LoginFormValues,
): FieldErrors<LoginFormValues> {
  const errors: FieldErrors<LoginFormValues> = {}

  const emailError = validateEmail(values.email)
  if (emailError) errors.email = emailError

  if (!values.password) {
    errors.password = 'Enter your password.'
  }

  return errors
}

export interface PasswordRequirement {
  label: string
  met: boolean
}

export function getPasswordRequirements(
  password: string,
): PasswordRequirement[] {
  return [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'Uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'Lowercase letter', met: /[a-z]/.test(password) },
    { label: 'Number', met: /\d/.test(password) },
    { label: 'Special character', met: /[^A-Za-z0-9]/.test(password) },
  ]
}
