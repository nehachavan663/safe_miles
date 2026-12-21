import { describe, expect, it } from 'vitest'

import {
  calculateBearing,
  calculateDistanceKm,
  describeDirection,
  formatDistanceKm,
  formatDurationMinutes,
  getTripSummary,
  normalizeAccuracy,
  normalizeBearing,
  normalizeCoordinate,
} from '../utils/geo'

describe('geo utilities', () => {
  it('normalizes coordinates to six decimals and accuracy to two', () => {
    expect(normalizeCoordinate(12.9716123456)).toBe(12.971612)
    expect(normalizeCoordinate(77.6412987654)).toBe(77.641299)
    expect(normalizeCoordinate(-0.0000001)).toBe(0)
    expect(normalizeAccuracy(18.126789)).toBe(18.13)
    expect(normalizeAccuracy(10)).toBe(10)
    expect(Number.isNaN(normalizeCoordinate(Number.NaN))).toBe(true)
    expect(normalizeAccuracy(Number.POSITIVE_INFINITY)).toBe(
      Number.POSITIVE_INFINITY,
    )
  })

  it('normalizes bearings into 0-360 degrees', () => {
    expect(normalizeBearing(0)).toBe(0)
    expect(normalizeBearing(360)).toBe(0)
    expect(normalizeBearing(-90)).toBe(270)
    expect(normalizeBearing(725)).toBe(5)
  })

  it('calculates distance and initial bearing', () => {
    expect(
      calculateDistanceKm(
        { latitude: 0, longitude: 0 },
        { latitude: 0, longitude: 1 },
      ),
    ).toBeCloseTo(111.195, 2)

    expect(
      calculateBearing(
        { latitude: 0, longitude: 0 },
        { latitude: 0, longitude: 1 },
      ),
    ).toBeCloseTo(90, 5)

    expect(
      calculateBearing(
        { latitude: 0, longitude: 0 },
        { latitude: 1, longitude: 0 },
      ),
    ).toBeCloseTo(0, 5)
  })

  it('maps all eight compass directions including boundaries', () => {
    expect(describeDirection(0)?.direction).toBe('North')
    expect(describeDirection(22.4)?.direction).toBe('North')
    expect(describeDirection(22.5)?.direction).toBe('North-east')
    expect(describeDirection(90)?.direction).toBe('East')
    expect(describeDirection(135)?.direction).toBe('South-east')
    expect(describeDirection(180)?.direction).toBe('South')
    expect(describeDirection(225)?.direction).toBe('South-west')
    expect(describeDirection(270)?.direction).toBe('West')
    expect(describeDirection(315)?.direction).toBe('North-west')
    expect(describeDirection(337.5)?.direction).toBe('North')
    expect(describeDirection(359)?.direction).toBe('North')
  })

  it('returns a trip summary for valid coordinates', () => {
    const summary = getTripSummary(
      { latitude: 12.9716, longitude: 77.5946 },
      { latitude: 12.9352, longitude: 77.6245 },
    )

    expect(summary).not.toBeNull()
    expect(summary?.distanceKm).toBeGreaterThan(0)
    expect(summary?.direction).toBeTruthy()
  })

  it('formats distances for display', () => {
    expect(formatDistanceKm(0.45)).toBe('450 m')
    expect(formatDistanceKm(1.25)).toBe('1.3 km')
    expect(formatDistanceKm(12.4)).toBe('12 km')
    expect(formatDistanceKm(Number.NaN)).toBe('Distance unavailable')
  })

  it('formats route durations for display', () => {
    expect(formatDurationMinutes(0.4)).toBe('Less than a minute')
    expect(formatDurationMinutes(18)).toBe('18 min')
    expect(formatDurationMinutes(60)).toBe('1 hr')
    expect(formatDurationMinutes(95)).toBe('1 hr 35 min')
    expect(formatDurationMinutes(Number.NaN)).toBe('Duration unavailable')
  })

  it('rejects invalid coordinates', () => {
    expect(
      getTripSummary(
        { latitude: 91, longitude: 0 },
        { latitude: 0, longitude: 0 },
      ),
    ).toBeNull()
    expect(
      calculateDistanceKm(
        { latitude: 0, longitude: 0 },
        { latitude: Number.NaN, longitude: 0 },
      ),
    ).toBeNaN()
  })
})
