export function calculatePricePerSeat(
  totalPrice: string | number,
  availableSeats: number,
): number | null {
  const total =
    typeof totalPrice === 'number' ? totalPrice : Number(totalPrice)
  if (
    !Number.isFinite(total) ||
    total < 0 ||
    !Number.isInteger(availableSeats) ||
    availableSeats < 1
  ) {
    return null
  }

  return Math.round((total / availableSeats) * 100) / 100
}

export function getRideTotalPrice(ride: {
  total_price?: string | null
  price_per_seat: string
  capacity_seats?: number
  available_seats: number
}): string | null {
  if (ride.total_price != null && ride.total_price !== '') {
    return ride.total_price
  }

  const seats = ride.capacity_seats ?? ride.available_seats
  const pricePerSeat = Number(ride.price_per_seat)
  if (!Number.isFinite(pricePerSeat) || seats < 1) {
    return null
  }

  return String(Math.round(pricePerSeat * seats * 100) / 100)
}
