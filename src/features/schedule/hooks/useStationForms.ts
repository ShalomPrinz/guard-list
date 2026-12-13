import { useState, useEffect } from 'react'
import type { ShortListWizardSession, StationConfig, WizardSession } from '../../../shared/types'
import {
  initialStationCount,
  initialStationForms,
  parseCustomCount,
  resizeStationForms,
  type NewStationTime,
  type StationForm,
} from '../logic/stationForms'

/** Step 1's station count selector, per-station names and new-station start times. */
export default function useStationForms(
  isShortList: boolean,
  session: WizardSession | null,
  shortListSession: ShortListWizardSession | null,
  savedConfigs: StationConfig[],
) {
  const activeSession = isShortList ? shortListSession : session
  const initCount = initialStationCount(activeSession?.stations.length, savedConfigs.length)

  const [stationCount, setStationCount] = useState(initCount)
  const [useCustom, setUseCustom] = useState(initCount > 4)
  const [customStr, setCustomStr] = useState(initCount > 4 ? String(initCount) : '')

  const [stationForms, setStationForms] = useState<StationForm[]>(() =>
    initialStationForms(isShortList, shortListSession, session, stationCount, savedConfigs),
  )

  // Per new-station (in continue mode) start time selection
  const [newStationTimes, setNewStationTimes] = useState<Record<string, NewStationTime>>({})

  // savedConfigs is stable (computed once at mount), so only stationCount needs to be a dependency
  useEffect(() => {
    setStationForms((prev) => resizeStationForms(prev, stationCount, savedConfigs))
  }, [stationCount]) // eslint-disable-line react-hooks/exhaustive-deps -- intentional: effect only reacts to stationCount changes; setStations is a stable setter and prev state is accessed via functional update

  function handleFixedCount(n: number) {
    setStationCount(n)
    setUseCustom(false)
  }

  function handleCustomChange(val: string) {
    const parsed = parseCustomCount(val)
    setCustomStr(parsed.customStr)
    if (parsed.count !== null) setStationCount(parsed.count)
  }

  function updateStation(index: number, patch: Partial<StationForm>) {
    setStationForms((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)))
  }

  function setNewStationTime(stationId: string, sel: NewStationTime) {
    setNewStationTimes((prev) => ({ ...prev, [stationId]: sel }))
  }

  return {
    stationCount,
    useCustom,
    customStr,
    stationForms,
    newStationTimes,
    handleFixedCount,
    handleCustomChange,
    openCustom: () => setUseCustom(true),
    updateStation,
    setNewStationTime,
  }
}
