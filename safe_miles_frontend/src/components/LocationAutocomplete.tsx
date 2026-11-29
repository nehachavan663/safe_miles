import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'

import { MapPinIcon, SearchIcon, XIcon } from './Icons'
import { searchLocations } from '../services/geocoding'
import type { LocationSuggestion, SelectedLocation } from '../types'

type SearchState = 'idle' | 'loading' | 'error' | 'success'

interface LocationAutocompleteProps {
  id: string
  label: string
  value: SelectedLocation | null
  onChange: (location: SelectedLocation | null) => void
  placeholder?: string
  hint?: string
  error?: string
  disabled?: boolean
}

export function LocationAutocomplete({
  id,
  label,
  value,
  onChange,
  placeholder = 'Search for an area, landmark or address',
  hint,
  error,
  disabled = false,
}: LocationAutocompleteProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(value?.label ?? '')
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([])
  const [searchState, setSearchState] = useState<SearchState>('idle')
  const [searchError, setSearchError] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [])

  useEffect(() => {
    const normalized = query.trim()

    if (value || disabled || normalized.length < 2) return

    const controller = new AbortController()
    let cancelled = false

    const timeout = window.setTimeout(() => {
      setSearchState('loading')
      searchLocations(normalized, controller.signal)
        .then((results) => {
          if (cancelled || controller.signal.aborted) return
          setSuggestions(results)
          setSearchState('success')
          setActiveIndex(-1)
        })
        .catch(() => {
          if (cancelled || controller.signal.aborted) return
          setSuggestions([])
          setSearchState('error')
          setSearchError(
            'Location search is unavailable. Try again or choose a point on the map.',
          )
        })
    }, 350)

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [query, value, disabled])

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const nextQuery = event.target.value
    setQuery(nextQuery)
    setActiveIndex(-1)
    setIsOpen(true)
    setSuggestions([])
    setSearchError('')
    setSearchState(nextQuery.trim().length >= 2 ? 'loading' : 'idle')

    if (value) {
      onChange(null)
    }
  }

  function handleSelect(suggestion: LocationSuggestion) {
    onChange({ ...suggestion, source: 'search' })
    setQuery(suggestion.label)
    setSuggestions([])
    setSearchState('idle')
    setIsOpen(false)
    setActiveIndex(-1)
  }

  function handleClear() {
    onChange(null)
    setQuery('')
    setSuggestions([])
    setSearchState('idle')
    setSearchError('')
    setIsOpen(false)
    setActiveIndex(-1)
    inputRef.current?.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setIsOpen(false)
      setActiveIndex(-1)
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setIsOpen(true)
      if (suggestions.length > 0) {
        setActiveIndex((current) =>
          current < suggestions.length - 1 ? current + 1 : 0,
        )
      }
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (suggestions.length > 0) {
        setActiveIndex((current) =>
          current > 0 ? current - 1 : suggestions.length - 1,
        )
      }
      return
    }

    if (event.key === 'Enter' && isOpen && activeIndex >= 0) {
      const suggestion = suggestions[activeIndex]
      if (suggestion) {
        event.preventDefault()
        handleSelect(suggestion)
      }
    }
  }

  const showSuggestions =
    isOpen && !value && query.trim().length >= 2 && !disabled
  const listboxId = `${id}-suggestions`
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined

  return (
    <div className="location-autocomplete" ref={rootRef}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="location-input-wrap">
        <span className="location-input-icon" aria-hidden="true">
          <SearchIcon width={16} height={16} />
        </span>
        <input
          ref={inputRef}
          id={id}
          className={`field-input location-input${error ? ' has-error' : ''}`.trim()}
          value={value ? value.label : query}
          onChange={handleInputChange}
          onFocus={() => {
            if (!value) setIsOpen(true)
          }}
          onBlur={(event) => {
            if (!rootRef.current?.contains(event.relatedTarget as Node)) {
              setIsOpen(false)
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showSuggestions}
          aria-controls={listboxId}
          aria-activedescendant={
            activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined
          }
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
        />
        {value ? (
          <button
            type="button"
            className="location-clear"
            onClick={handleClear}
            disabled={disabled}
            aria-label={`Clear ${label.toLowerCase()}`}
          >
            <XIcon width={14} height={14} />
          </button>
        ) : null}

        {showSuggestions ? (
          <div className="location-suggestions" id={listboxId} role="listbox">
            {searchState === 'loading' ? (
              <p className="location-suggestion-status">
                <span className="spinner" aria-hidden="true" />
                Searching for places…
              </p>
            ) : null}

            {searchState === 'error' ? (
              <p className="location-suggestion-status location-suggestion-error">
                {searchError}
              </p>
            ) : null}

            {searchState === 'success' && suggestions.length === 0 ? (
              <p className="location-suggestion-status">
                No places found. Try a different search or choose a point on the
                map.
              </p>
            ) : null}

            {suggestions.map((suggestion, index) => (
              <button
                type="button"
                key={suggestion.id}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                className={`location-suggestion${index === activeIndex ? ' is-active' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleSelect(suggestion)}
              >
                <MapPinIcon width={16} height={16} />
                <span>
                  <span className="location-suggestion-name">
                    {suggestion.name}
                  </span>
                  <span className="location-suggestion-address">
                    {suggestion.address}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {value ? (
        <div className="location-selected">
          <div className="location-selected-head">
            <span>
              <MapPinIcon width={14} height={14} />
              Selected location
            </span>
            {value.manuallyAdjusted ? (
              <span className="badge badge-neutral">Map adjusted</span>
            ) : null}
          </div>
          <p className="location-selected-name">{value.name}</p>
          <p className="location-selected-address">{value.address}</p>
          {value.addressLookupFailed ? (
            <p className="field-hint">
              Address lookup failed for this point. Confirm the map pin before
              continuing.
            </p>
          ) : null}
        </div>
      ) : hint ? (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      ) : null}

      {error ? (
        <p className="field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
