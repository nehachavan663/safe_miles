import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { Alert } from '../components/Alert'
import { CheckIcon, ShieldIcon, UsersIcon } from '../components/Icons'
import { TextField } from '../components/TextField'
import { useToast } from '../hooks/useToast'
import { getApiErrorMessage } from '../services/api'
import {
  createTrustedContact,
  deleteTrustedContact,
  fetchTrustedContacts,
  updateTrustedContact,
} from '../services/safety'
import type { TrustedContact } from '../types'
import { normalizeFullName, validateFullName, validatePhone } from '../utils/validation'

interface ContactFormValues {
  name: string
  phone: string
  relationship: string
  isPrimary: boolean
}

interface ContactFormErrors {
  name?: string
  phone?: string
}

const emptyForm: ContactFormValues = {
  name: '',
  phone: '',
  relationship: '',
  isPrimary: false,
}

export default function TrustedContacts() {
  const { notify } = useToast()
  const [contacts, setContacts] = useState<TrustedContact[]>([])
  const [values, setValues] = useState<ContactFormValues>(emptyForm)
  const [errors, setErrors] = useState<ContactFormErrors>({})
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const savingRef = useRef(false)

  useEffect(() => {
    let isActive = true

    fetchTrustedContacts()
      .then((items) => {
        if (!isActive) return
        setContacts(items)
        setError('')
      })
      .catch((loadError) => {
        if (!isActive) return
        setError(getApiErrorMessage(loadError, 'We could not load contacts.'))
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })

    return () => {
      isActive = false
    }
  }, [])

  function setField<K extends keyof ContactFormValues>(
    field: K,
    value: ContactFormValues[K],
  ) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingRef.current) return

    const nextErrors: ContactFormErrors = {}
    const nameError = validateFullName(values.name)
    const phoneError = validatePhone(values.phone)
    if (nameError) nextErrors.name = nameError
    if (phoneError) nextErrors.phone = phoneError
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    savingRef.current = true
    setIsSaving(true)
    setError('')
    try {
      const contact = await createTrustedContact({
        name: normalizeFullName(values.name),
        phone: values.phone.trim(),
        relationship: values.relationship.trim() || null,
        is_primary: values.isPrimary,
      })
      setContacts((current) => [
        ...current.map((item) =>
          contact.is_primary ? { ...item, is_primary: false } : item,
        ),
        contact,
      ])
      setValues(emptyForm)
      notify('Trusted contact added.', 'success')
    } catch (submitError) {
      setError(getApiErrorMessage(submitError, 'We could not add this contact.'))
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  async function makePrimary(contact: TrustedContact) {
    if (busyId || contact.is_primary) return
    setBusyId(contact.id)
    try {
      const updated = await updateTrustedContact(contact.id, {
        is_primary: true,
      })
      setContacts((current) =>
        current.map((item) => ({
          ...item,
          is_primary: item.id === updated.id,
        })),
      )
      notify('Primary contact updated.', 'success')
    } catch (updateError) {
      notify(
        getApiErrorMessage(updateError, 'We could not update this contact.'),
        'error',
      )
    } finally {
      setBusyId(null)
    }
  }

  async function remove(contact: TrustedContact) {
    if (busyId) return
    setBusyId(contact.id)
    try {
      await deleteTrustedContact(contact.id)
      setContacts((current) => current.filter((item) => item.id !== contact.id))
      notify('Trusted contact removed.', 'success')
    } catch (deleteError) {
      notify(
        getApiErrorMessage(deleteError, 'We could not remove this contact.'),
        'error',
      )
    } finally {
      setBusyId(null)
    }
  }

  const primary = contacts.find((contact) => contact.is_primary)

  return (
    <div>
      <div className="page-header page-header-row">
        <div>
          <span className="page-eyebrow">
            <UsersIcon width={14} height={14} />
            Safety network
          </span>
          <h1 className="page-title">Trusted contacts</h1>
          <p className="page-subtitle">
            Save the people you want to reach first when you need help.
          </p>
        </div>
      </div>

      <div className="ride-page-grid u-mt-6">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Add a contact</h2>
              <p className="card-description">
                Name and phone number are required. Details stay on your account.
              </p>
            </div>
            <UsersIcon width={20} height={20} />
          </div>
          <form onSubmit={handleSubmit} noValidate className="form-stack u-mt-5">
            {error ? <Alert variant="error">{error}</Alert> : null}
            <TextField
              id="contact-name"
              label="Contact name"
              value={values.name}
              onChange={(event) => setField('name', event.target.value)}
              error={errors.name}
              autoComplete="name"
            />
            <TextField
              id="contact-phone"
              label="Phone number"
              value={values.phone}
              onChange={(event) => setField('phone', event.target.value)}
              error={errors.phone}
              placeholder="+91 98765 43210"
              autoComplete="tel"
            />
            <TextField
              id="contact-relationship"
              label="Relationship"
              value={values.relationship}
              onChange={(event) => setField('relationship', event.target.value)}
              placeholder="Sister, friend, parent…"
            />
            <label className="checkbox-field" htmlFor="contact-primary">
              <input
                id="contact-primary"
                className="checkbox-input"
                type="checkbox"
                checked={values.isPrimary}
                onChange={(event) => setField('isPrimary', event.target.checked)}
              />
              Set as primary contact
            </label>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  Saving…
                </>
              ) : (
                'Add contact'
              )}
            </button>
          </form>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Your contacts</h2>
              <p className="card-description">
                {primary
                  ? `Primary: ${primary.name}`
                  : 'No primary contact selected yet.'}
              </p>
            </div>
            <ShieldIcon width={20} height={20} />
          </div>
          {isLoading ? (
            <div className="loading-row u-mt-4">
              <span className="spinner" aria-hidden="true" />
              Loading contacts…
            </div>
          ) : contacts.length === 0 ? (
            <p className="field-hint u-mt-4">
              Add at least one trusted contact before your next ride.
            </p>
          ) : (
            <ul className="account-health-list u-mt-4">
              {contacts.map((contact) => (
                <li key={contact.id} className="health-row">
                  <div>
                    <span className="health-label">
                      {contact.name}
                      {contact.is_primary ? (
                        <span className="status-pill">
                          <CheckIcon width={12} height={12} />
                          Primary
                        </span>
                      ) : null}
                    </span>
                    <p className="field-hint u-mt-1">
                      {contact.phone}
                      {contact.relationship ? ` · ${contact.relationship}` : ''}
                    </p>
                  </div>
                  <div>
                    {!contact.is_primary ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void makePrimary(contact)}
                        disabled={busyId !== null}
                      >
                        Make primary
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => void remove(contact)}
                      disabled={busyId !== null}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
