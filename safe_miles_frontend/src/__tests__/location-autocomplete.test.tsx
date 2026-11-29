import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { LocationAutocomplete } from '../components/LocationAutocomplete'
import type { LocationSuggestion, SelectedLocation } from '../types'

const geocodingMocks = vi.hoisted(() => ({
  searchLocations: vi.fn(),
}))

vi.mock('../services/geocoding', () => geocodingMocks)

const suggestion: LocationSuggestion = {
  id: 'photon:1',
  name: 'Indiranagar',
  label: 'Indiranagar, Bengaluru, Karnataka',
  address: '100 Feet Road, Indiranagar, Bengaluru, Karnataka, India',
  area: 'Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  latitude: 12.9719,
  longitude: 77.6412,
}

function Harness({
  onSelected,
}: {
  onSelected: (location: SelectedLocation | null) => void
}) {
  const [value, setValue] = useState<SelectedLocation | null>(null)

  return (
    <LocationAutocomplete
      id="pickup"
      label="Pickup location"
      value={value}
      onChange={(location) => {
        setValue(location)
        onSelected(location)
      }}
    />
  )
}

describe('LocationAutocomplete', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    geocodingMocks.searchLocations.mockResolvedValue([suggestion])
  })

  it('searches after typing and selects a suggestion explicitly', async () => {
    const user = userEvent.setup()
    const onSelected = vi.fn()
    render(<Harness onSelected={onSelected} />)

    await user.type(screen.getByLabelText('Pickup location'), 'Indira')
    const option = await screen.findByRole('option', { name: /Indiranagar/i })

    expect(geocodingMocks.searchLocations).toHaveBeenCalled()
    expect(onSelected).not.toHaveBeenCalled()

    await user.click(option)

    expect(onSelected).toHaveBeenCalledWith({
      ...suggestion,
      source: 'search',
    })
    expect(screen.getByText('Selected location')).toBeInTheDocument()
    expect(screen.getByText(suggestion.address)).toBeInTheDocument()
  })

  it('clears stale selection when the input text changes', async () => {
    const user = userEvent.setup()
    const onSelected = vi.fn()
    render(<Harness onSelected={onSelected} />)

    const input = screen.getByLabelText('Pickup location')
    await user.type(input, 'Indira')
    await user.click(await screen.findByRole('option', { name: /Indiranagar/i }))
    onSelected.mockClear()

    await user.type(input, 'x')

    expect(onSelected).toHaveBeenCalledWith(null)
  })

  it('clears the selection and input', async () => {
    const user = userEvent.setup()
    const onSelected = vi.fn()
    render(<Harness onSelected={onSelected} />)

    const input = screen.getByLabelText('Pickup location')
    await user.type(input, 'Indira')
    await user.click(await screen.findByRole('option', { name: /Indiranagar/i }))

    await user.click(
      screen.getByRole('button', { name: /clear pickup location/i }),
    )

    expect(input).toHaveValue('')
    expect(onSelected).toHaveBeenLastCalledWith(null)
    expect(screen.queryByText('Selected location')).not.toBeInTheDocument()
  })

  it('shows an empty result message without selecting anything', async () => {
    geocodingMocks.searchLocations.mockResolvedValue([])
    const user = userEvent.setup()
    const onSelected = vi.fn()
    render(<Harness onSelected={onSelected} />)

    await user.type(screen.getByLabelText('Pickup location'), 'Nowhere')

    expect(
      await screen.findByText(/no places found/i),
    ).toBeInTheDocument()
    expect(onSelected).not.toHaveBeenCalled()
  })
})
