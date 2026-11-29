import { useCallback, useEffect, useRef, useState } from 'react'

import {
  createMapFallbackLocation,
  resolveMapLocation,
} from '../services/geocoding'
import type { SelectedLocation } from '../types'

export type MapSelectionTarget = 'pickup' | 'destination'

const targets: MapSelectionTarget[] = ['pickup', 'destination']

export function useMapLocationPicker(
  onResolved: (target: MapSelectionTarget, location: SelectedLocation) => void,
) {
  const [activeTarget, setActiveTarget] =
    useState<MapSelectionTarget>('pickup')
  const [resolvingTargets, setResolvingTargets] = useState<
    MapSelectionTarget[]
  >([])
  const controllersRef = useRef<
    Partial<Record<MapSelectionTarget, AbortController>>
  >({})
  const onResolvedRef = useRef(onResolved)

  useEffect(() => {
    onResolvedRef.current = onResolved
  }, [onResolved])

  useEffect(() => {
    const controllers = controllersRef.current
    return () => {
      for (const target of targets) {
        controllers[target]?.abort()
      }
    }
  }, [])

  const markResolving = useCallback(
    (target: MapSelectionTarget, active: boolean) => {
      setResolvingTargets((current) => {
        const exists = current.includes(target)
        if (active && !exists) return [...current, target]
        if (!active && exists) return current.filter((item) => item !== target)
        return current
      })
    },
    [],
  )

  const cancelMapSelection = useCallback(
    (target?: MapSelectionTarget) => {
      for (const item of target ? [target] : targets) {
        controllersRef.current[item]?.abort()
        delete controllersRef.current[item]
        markResolving(item, false)
      }
    },
    [markResolving],
  )

  const selectOnMap = useCallback(
    async (
      target: MapSelectionTarget,
      latitude: number,
      longitude: number,
    ) => {
      controllersRef.current[target]?.abort()
      const controller = new AbortController()
      controllersRef.current[target] = controller
      markResolving(target, true)
      onResolvedRef.current(
        target,
        createMapFallbackLocation(latitude, longitude),
      )

      try {
        const location = await resolveMapLocation(
          latitude,
          longitude,
          controller.signal,
        )
        if (!controller.signal.aborted) {
          onResolvedRef.current(target, location)
        }
      } catch {
        if (!controller.signal.aborted) {
          onResolvedRef.current(
            target,
            createMapFallbackLocation(latitude, longitude),
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          delete controllersRef.current[target]
          markResolving(target, false)
        }
      }
    },
    [markResolving],
  )

  return {
    activeTarget,
    setActiveTarget,
    isResolving: resolvingTargets.length > 0,
    selectOnMap,
    cancelMapSelection,
  }
}
