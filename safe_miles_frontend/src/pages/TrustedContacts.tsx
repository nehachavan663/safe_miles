import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import { Alert } from '../components/Alert'
import {
  CheckIcon,
  PencilIcon,
  ShieldIcon,
  TrashIcon,
  UsersIcon,
} from '../components/Icons'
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
import {
  normalizeFullName,
  validateEmail,
  validateFullName,
  validatePhone,
} from '../utils/validation'

// ── Form types ────────────────────────────────────────────────────────────────

interface ContactFormValues {
  name: string
  phone: string
  email: string
  relationship: string
  isPrimary: boolean
}

interface ContactFormErrors {
  name?: string
  phone?: string
  email?: string
}

const emptyForm: ContactFormValues = {
  name: '',
  phone: '',
  email: '',
  relationship: '',
  isPrimary: false,
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function validateForm(values: ContactFormValues): ContactFormErrors {
  const errors: ContactFormErrors = {}
  const nameError = validateFullName(values.name)
  if (nameError) errors.name = nameError
  if (values.phone.trim()) {
    const phoneError = validatePhone(values.phone)
    if (phoneError) errors.phone = phoneError
  } else {
    errors.phone = 'Phone number is required.'
  }
  if (values.email.trim()) {
    const emailError = validateEmail(values.email)
    if (emailError) errors.email = emailError
  }
  return errors
}

function contactToForm(contact: TrustedContact): ContactFormValues {
  return {
    name: contact.name,
    phone: contact.phone,
    email: contact.email ?? '',
    relationship: contact.relationship ?? '',
    isPrimary: contact.is_primary,
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function TrustedContacts() {
  const { notify } = useToast()

  const [contacts, setContacts] = useState<TrustedContact[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // Add form state
  const [addValues, setAddValues] = useState<ContactFormValues>(emptyForm)
  const [addErrors, setAddErrors] = useState<ContactFormErrors>({})
  const [addFormError, setAddFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const savingRef = useRef(false)

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValues, setEditValues] = useState<ContactFormValues>(emptyForm)
  const [editErrors, setEditErrors] = useState<ContactFormErrors>({})
  const [editFormError, setEditFormError] = useState('')
  const [isUpdating, setIsUpdating] = useState(false)
  const updatingRef = useRef(false)

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  // ── Load contacts ────────────────────────────────────────────────────────────
  useEffect(() => {
    let isActive = true
    fetchTrustedContacts()
      .then((items) => {
        if (!isActive) return
        setContacts(items)
        setLoadError('')
      })
      .catch((err) => {
        if (!isActive) return
        setLoadError(getApiErrorMessage(err, 'Could not load contacts.'))
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })
    return () => { isActive = false }
  }, [])

  // ── Add contact ──────────────────────────────────────────────────────────────
  function setAddField<K extends keyof ContactFormValues>(
    field: K,
    value: ContactFormValues[K],
  ) {
    setAddValues((c) => ({ ...c, [field]: value }))
    setAddErrors((c) => ({ ...c, [field]: undefined }))
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (savingRef.current) return
    const errors = validateForm(addValues)
    if (Object.keys(errors).length > 0) {
      setAddErrors(errors)
      return
    }
    savingRef.current = true
    setIsSaving(true)
    setAddFormError('')
    try {
      const payload: {
        name: string
        phone: string
        email?: string | null
        relationship: string | null
        is_primary: boolean
      } = {
        name: normalizeFullName(addValues.name),
        phone: addValues.phone.trim(),
        relationship: addValues.relationship.trim() || null,
        is_primary: addValues.isPrimary,
      }
      if (addValues.email.trim()) {
        payload.email = addValues.email.trim()
      }
      const contact = await createTrustedContact(payload)
      setContacts((prev) => [
        ...prev.map((item) =>
          contact.is_primary ? { ...item, is_primary: false } : item,
        ),
        contact,
      ])
      setAddValues(emptyForm)
      notify('Trusted contact added.', 'success')
    } catch (err) {
      setAddFormError(getApiErrorMessage(err, 'Could not add this contact.'))
    } finally {
      savingRef.current = false
      setIsSaving(false)
    }
  }

  // ── Edit contact ─────────────────────────────────────────────────────────────
  function openEdit(contact: TrustedContact) {
    setEditingId(contact.id)
    setEditValues(contactToForm(contact))
    setEditErrors({})
    setEditFormError('')
  }

  function cancelEdit() {
    setEditingId(null)
  }

  function setEditField<K extends keyof ContactFormValues>(
    field: K,
    value: ContactFormValues[K],
  ) {
    setEditValues((c) => ({ ...c, [field]: value }))
    setEditErrors((c) => ({ ...c, [field]: undefined }))
  }

  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingId || updatingRef.current) return
    const errors = validateForm(editValues)
    if (Object.keys(errors).length > 0) {
      setEditErrors(errors)
      return
    }
    updatingRef.current = true
    setIsUpdating(true)
    setEditFormError('')
    try {
      const updated = await updateTrustedContact(editingId, {
        name: normalizeFullName(editValues.name),
        phone: editValues.phone.trim(),
        email: editValues.email.trim() || null,
        relationship: editValues.relationship.trim() || null,
        is_primary: editValues.isPrimary,
      })
      setContacts((prev) =>
        prev.map((item) => {
          if (item.id === updated.id) return updated
          if (updated.is_primary) return { ...item, is_primary: false }
          return item
        }),
      )
      setEditingId(null)
      notify('Contact updated.', 'success')
    } catch (err) {
      setEditFormError(getApiErrorMessage(err, 'Could not update this contact.'))
    } finally {
      updatingRef.current = false
      setIsUpdating(false)
    }
  }

  // ── Make primary ─────────────────────────────────────────────────────────────
  async function makePrimary(contact: TrustedContact) {
    if (busyId || contact.is_primary) return
    setBusyId(contact.id)
    try {
      const updated = await updateTrustedContact(contact.id, { is_primary: true })
      setContacts((prev) =>
        prev.map((item) => ({
          ...item,
          is_primary: item.id === updated.id,
        })),
      )
      notify('Primary contact updated.', 'success')
    } catch (err) {
      notify(getApiErrorMessage(err, 'Could not update this contact.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  // ── Delete contact ────────────────────────────────────────────────────────────
  async function confirmDelete() {
    if (!confirmDeleteId || busyId) return
    const id = confirmDeleteId
    setConfirmDeleteId(null)
    setBusyId(id)
    try {
      await deleteTrustedContact(id)
      setContacts((prev) => prev.filter((item) => item.id !== id))
      notify('Trusted contact removed.', 'success')
    } catch (err) {
      notify(getApiErrorMessage(err, 'Could not remove this contact.'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const primary = contacts.find((c) => c.is_primary)

  // ── Render ────────────────────────────────────────────────────────────────────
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
        {/* ── Add contact form ── */}
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Add a contact</h2>
              <p className="card-description">
                Name and phone are required. Email is optional but recommended.
              </p>
            </div>
            <UsersIcon width={20} height={20} />
          </div>
          <form onSubmit={handleAdd} noValidate className="form-stack u-mt-5">
            {addFormError ? (
              <Alert variant="error">{addFormError}</Alert>
            ) : null}
            <TextField
              id="contact-name"
              label="Contact name"
              value={addValues.name}
              onChange={(e) => setAddField('name', e.target.value)}
              error={addErrors.name}
              autoComplete="name"
            />
            <TextField
              id="contact-phone"
              label="Phone number"
              value={addValues.phone}
              onChange={(e) => setAddField('phone', e.target.value)}
              error={addErrors.phone}
              placeholder="+91 98765 43210"
              autoComplete="tel"
            />
            <TextField
              id="contact-email"
              label="Email address (optional)"
              type="email"
              value={addValues.email}
              onChange={(e) => setAddField('email', e.target.value)}
              error={addErrors.email}
              autoComplete="email"
            />
            <TextField
              id="contact-relationship"
              label="Relationship"
              value={addValues.relationship}
              onChange={(e) => setAddField('relationship', e.target.value)}
              placeholder="Sister, friend, parent…"
            />
            <label className="checkbox-field" htmlFor="contact-primary">
              <input
                id="contact-primary"
                className="checkbox-input"
                type="checkbox"
                checked={addValues.isPrimary}
                onChange={(e) => setAddField('isPrimary', e.target.checked)}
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

        {/* ── Contact list ── */}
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

          {loadError ? (
            <div className="u-mt-4">
              <Alert variant="error">{loadError}</Alert>
            </div>
          ) : null}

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
                  {editingId === contact.id ? (
                    /* ── Inline edit form ── */
                    <form
                      onSubmit={handleUpdate}
                      noValidate
                      className="form-stack u-mt-2 u-w-full"
                      aria-label={`Edit ${contact.name}`}
                    >
                      {editFormError ? (
                        <Alert variant="error">{editFormError}</Alert>
                      ) : null}
                      <TextField
                        id={`edit-name-${contact.id}`}
                        label="Contact name"
                        value={editValues.name}
                        onChange={(e) => setEditField('name', e.target.value)}
                        error={editErrors.name}
                        autoComplete="name"
                      />
                      <TextField
                        id={`edit-phone-${contact.id}`}
                        label="Phone number"
                        value={editValues.phone}
                        onChange={(e) => setEditField('phone', e.target.value)}
                        error={editErrors.phone}
                        autoComplete="tel"
                      />
                      <TextField
                        id={`edit-email-${contact.id}`}
                        label="Email address (optional)"
                        type="email"
                        value={editValues.email}
                        onChange={(e) => setEditField('email', e.target.value)}
                        error={editErrors.email}
                        autoComplete="email"
                      />
                      <TextField
                        id={`edit-relationship-${contact.id}`}
                        label="Relationship"
                        value={editValues.relationship}
                        onChange={(e) =>
                          setEditField('relationship', e.target.value)
                        }
                        placeholder="Sister, friend, parent…"
                      />
                      <label
                        className="checkbox-field"
                        htmlFor={`edit-primary-${contact.id}`}
                      >
                        <input
                          id={`edit-primary-${contact.id}`}
                          className="checkbox-input"
                          type="checkbox"
                          checked={editValues.isPrimary}
                          onChange={(e) =>
                            setEditField('isPrimary', e.target.checked)
                          }
                        />
                        Set as primary contact
                      </label>
                      <div className="btn-row">
                        <button
                          type="submit"
                          className="btn btn-primary btn-sm"
                          disabled={isUpdating}
                        >
                          {isUpdating ? (
                            <>
                              <span className="spinner" aria-hidden="true" />
                              Saving…
                            </>
                          ) : (
                            'Save changes'
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={cancelEdit}
                          disabled={isUpdating}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : confirmDeleteId === contact.id ? (
                    /* ── Delete confirmation ── */
                    <div className="delete-confirm u-w-full" role="alert">
                      <p className="field-hint">
                        Remove <strong>{contact.name}</strong>? This cannot be
                        undone.
                      </p>
                      <div className="btn-row u-mt-2">
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={confirmDelete}
                          disabled={busyId !== null}
                        >
                          {busyId === contact.id ? (
                            <>
                              <span className="spinner" aria-hidden="true" />
                              Removing…
                            </>
                          ) : (
                            'Yes, remove'
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={busyId !== null}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ── Normal display row ── */
                    <>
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
                          {contact.email ? ` · ${contact.email}` : ''}
                          {contact.relationship
                            ? ` · ${contact.relationship}`
                            : ''}
                        </p>
                      </div>
                      <div className="btn-row">
                        {!contact.is_primary ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void makePrimary(contact)}
                            disabled={busyId !== null || editingId !== null}
                          >
                            Make primary
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          aria-label={`Edit ${contact.name}`}
                          onClick={() => openEdit(contact)}
                          disabled={busyId !== null || editingId !== null}
                        >
                          <PencilIcon width={13} height={13} />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          aria-label={`Remove ${contact.name}`}
                          onClick={() => setConfirmDeleteId(contact.id)}
                          disabled={busyId !== null || editingId !== null}
                        >
                          <TrashIcon width={13} height={13} />
                          Remove
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
