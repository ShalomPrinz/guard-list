import { useState, useEffect } from 'react'
import { useNavigate, useLocation, useParams } from 'react-router-dom'
import { getGroups } from '../../groups/storage/groups'
import { getScheduleById } from '../storage/schedules'
import { getStationsConfig, saveStationsConfig } from '../storage/stationsConfig'
import { useWizard, DEFAULT_TIME_CONFIG } from '../WizardContext'
import { useShortListWizard } from '../../short-list/ShortListWizardContext'
import StepIndicator from '../components/StepIndicator'
import Step1NoGroups from '../components/Step1NoGroups'
import Step1GroupSelector from '../components/Step1GroupSelector'
import Step1StationCountSelector from '../components/Step1StationCountSelector'
import Step1StationCard from '../components/Step1StationCard'
import useStationForms from '../hooks/useStationForms'
import {
  buildShortListSession,
  buildStationConfigs,
  buildWizardSession,
  buildWizardStations,
  validateStep1,
} from '../logic/stationForms'

export default function Step1_Stations() {
  const navigate = useNavigate()
  const location = useLocation()
  const { groupId: shortListGroupId } = useParams<{ groupId: string }>()
  const { session, initSession } = useWizard()
  const { session: shortListSession, setSession: setShortListSession } = useShortListWizard()

  const isShortList = location.pathname.startsWith('/short-list')

  const groups = getGroups()
  const savedConfigs = getStationsConfig()

  const isContinueMode = session?.mode === 'continue'
  // IDs of stations that were pre-filled from the previous round (they already have startTime set)
  const sessionStationIds = new Set(session?.stations.map((s) => s.config.id) ?? [])
  // Previous round schedule — needed for inherit-end-time option
  const parentSchedule =
    isContinueMode && session?.parentScheduleId
      ? getScheduleById(session.parentScheduleId)
      : undefined

  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    isShortList ? (shortListGroupId ?? '') : (session?.groupId ?? groups[0]?.id ?? ''),
  )

  // Declared before useStationForms so this mount effect still runs ahead of its resize effect
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    // Initialize short-list session on mount
    if (isShortList && !shortListSession && shortListGroupId) {
      setShortListSession(buildShortListSession(shortListGroupId, [], null))
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- intentional: runs once on mount; re-running when the session is set would re-seed it

  const {
    stationCount,
    useCustom,
    customStr,
    stationForms,
    newStationTimes,
    handleFixedCount,
    handleCustomChange,
    openCustom,
    updateStation,
    setNewStationTime,
  } = useStationForms(isShortList, session, shortListSession, savedConfigs)

  const [error, setError] = useState('')

  function handleNext() {
    const result = validateStep1(
      groups,
      selectedGroupId,
      isContinueMode,
      stationForms,
      sessionStationIds,
      newStationTimes,
    )
    if (!result.ok) {
      setError(result.error)
      return
    }

    if (isShortList) {
      setShortListSession(
        buildShortListSession(selectedGroupId, buildStationConfigs(stationForms), shortListSession),
      )
      navigate('/short-list/step2')
      return
    }

    const today = new Date().toISOString().split('T')[0]
    const stations = buildWizardStations(
      stationForms,
      session,
      newStationTimes,
      parentSchedule,
      DEFAULT_TIME_CONFIG,
      today,
    )

    // Persist station names for next session pre-fill
    saveStationsConfig(stations.map((s) => s.config))

    initSession(buildWizardSession(session, result.group, stations, DEFAULT_TIME_CONFIG, today))
    navigate('/schedule/new/step2')
  }

  if (groups.length === 0) {
    return <Step1NoGroups onBack={() => navigate('/')} />
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <StepIndicator current={1} total={4} />
      <h1 className="mb-6 text-xl font-bold text-gray-900 dark:text-gray-100">הגדרת עמדות</h1>

      <Step1GroupSelector
        groups={groups}
        selectedGroupId={selectedGroupId}
        onChange={(groupId) => {
          setSelectedGroupId(groupId)
          setError('')
        }}
      />

      <Step1StationCountSelector
        stationCount={stationCount}
        useCustom={useCustom}
        customStr={customStr}
        onFixedCount={handleFixedCount}
        onCustomOpen={openCustom}
        onCustomChange={handleCustomChange}
      />

      {/* Station cards */}
      <div className="mb-6 flex flex-col gap-3">
        {stationForms.map((station, i) => (
          <Step1StationCard
            key={station.id}
            station={station}
            index={i}
            isNewStation={isContinueMode && !sessionStationIds.has(station.id)}
            sel={newStationTimes[station.id]}
            sessionStartTime={session?.timeConfig.startTime}
            parentSchedule={parentSchedule}
            onNameChange={(name) => updateStation(i, { name })}
            onStartTimeChange={(sel) => setNewStationTime(station.id, sel)}
          />
        ))}
      </div>

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600 dark:bg-red-900/40 dark:text-red-300">
          {error}
        </p>
      )}

      {/* Navigation */}
      <div className="flex gap-3">
        <button
          onClick={() => {
            if (isShortList) setShortListSession(null)
            navigate('/')
          }}
          className="flex-1 rounded-2xl border border-gray-300 py-3 text-sm font-medium text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
        >
          ← חזרה
        </button>
        <button
          onClick={handleNext}
          className="flex-1 rounded-2xl bg-blue-600 py-3 text-sm font-semibold text-white active:bg-blue-700"
        >
          הבא →
        </button>
      </div>
    </div>
  )
}
