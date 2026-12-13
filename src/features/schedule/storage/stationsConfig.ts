import type { StationConfig } from '../../../shared/types'
import { kvSet } from '../../../services/cloudStorage'
import { notifyStorageChange } from '../../../shared/store/store'

export const STATIONS_CONFIG_KEY = 'stations_config'

export function parseStationsConfig(raw: string | null): StationConfig[] {
  if (!raw) return []
  try {
    return JSON.parse(raw) as StationConfig[]
  } catch {
    return []
  }
}

export function getStationsConfig(storage: Storage = window.localStorage): StationConfig[] {
  return parseStationsConfig(storage.getItem(STATIONS_CONFIG_KEY))
}

export function saveStationsConfig(
  configs: StationConfig[],
  storage: Storage = window.localStorage,
): void {
  storage.setItem(STATIONS_CONFIG_KEY, JSON.stringify(configs))
  notifyStorageChange()
  configs.forEach((c) => void kvSet('stationConfigs:' + c.id, c))
}
