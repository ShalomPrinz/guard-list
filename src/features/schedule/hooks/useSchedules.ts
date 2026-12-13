import { useMemo } from 'react'
import { useStoredValue } from '../../../shared/store/useStoredValue'
import { SCHEDULES_KEY, parseSchedules } from '../storage/schedules'
import { STATIONS_CONFIG_KEY, parseStationsConfig } from '../storage/stationsConfig'

export function useSchedules() {
  return useStoredValue(SCHEDULES_KEY, parseSchedules)
}

export function useSchedule(id: string | undefined) {
  const schedules = useSchedules()
  return useMemo(() => schedules.find((s) => s.id === id), [schedules, id])
}

export function useStationsConfig() {
  return useStoredValue(STATIONS_CONFIG_KEY, parseStationsConfig)
}
