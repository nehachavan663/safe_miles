import type { User } from '../types'

/**
 * Mirror of the backend rule in `matching_service.is_women_only_eligible`.
 *
 * This only drives the UI default so the app never sends a request the API is
 * guaranteed to reject. The server still enforces eligibility itself.
 */
export function isWomenOnlyEligible(
  user: Pick<User, 'gender'> | null | undefined,
): boolean {
  const gender = (user?.gender ?? '').trim().toLowerCase()
  return gender === 'woman'
}
