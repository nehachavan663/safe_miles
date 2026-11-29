import type { SelectedLocation } from '../types'

export function toRideLocationName(location: SelectedLocation): string {
  return location.label.length <= 255
    ? location.label
    : location.name.slice(0, 255)
}
