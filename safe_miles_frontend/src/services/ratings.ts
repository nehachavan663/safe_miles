import { api } from './api'
import type { Rating, RatingPayload } from '../types'

export async function createRating(payload: RatingPayload): Promise<Rating> {
  const response = await api.post<Rating>('/ratings', payload)
  return response.data
}

export async function fetchWrittenRatings(): Promise<Rating[]> {
  const response = await api.get<Rating[]>('/ratings/me/written')
  return response.data
}

export async function fetchReceivedRatings(): Promise<Rating[]> {
  const response = await api.get<Rating[]>('/ratings/me/received')
  return response.data
}
