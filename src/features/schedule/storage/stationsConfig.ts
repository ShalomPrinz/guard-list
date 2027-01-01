import type { StationConfig } from '../../../shared/types'
import { backupStationConfig } from '../../../services/backup'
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
  storeStationsConfig(configs, storage)
  for (const { id } of configs) backupStationConfig(id, storage)
}

/** Saves on the device only, for configs that came from the cloud. */
export function storeStationsConfig(
  configs: StationConfig[],
  storage: Storage = window.localStorage,
): void {
  storage.setItem(STATIONS_CONFIG_KEY, JSON.stringify(configs))
  notifyStorageChange()
}
