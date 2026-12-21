const WOMEN_ONLY_ACKNOWLEDGEMENT_KEY =
  'safe_miles_women_only_travel_acknowledged'

export function hasAcknowledgedWomenOnlyTravel(): boolean {
  try {
    return (
      window.sessionStorage.getItem(WOMEN_ONLY_ACKNOWLEDGEMENT_KEY) === 'true'
    )
  } catch {
    return false
  }
}

export function acknowledgeWomenOnlyTravel(): void {
  try {
    window.sessionStorage.setItem(WOMEN_ONLY_ACKNOWLEDGEMENT_KEY, 'true')
  } catch {
    // Acknowledgement still applies for the current page if storage is unavailable.
  }
}
