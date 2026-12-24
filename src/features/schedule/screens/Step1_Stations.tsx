import { useState, useEffect } from 'react'
import { useNavigate, useLocation, useParams } from 'react-router-dom'
import { useGroups } from '../../groups/hooks/useGroups'
import { saveStationsConfig } from '../storage/stationsConfig'
import { useSchedule, useStationsConfig } from '../hooks/useSchedules'
import { useWizard, DEFAULT_TIME_CONFIG } from '../WizardContext'
import { useShortListWizard } from '../../short-list/ShortListWizardContext'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { localToday } from '../../../shared/logic/formatting'
import StepHeader from '../../../shared/ui/StepHeader'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
import Screen from '../../../shared/ui/Screen'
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
  const totalSteps = isShortList ? 2 : 4

  const groups = useGroups()
  const savedConfigs = useStationsConfig()

  const isContinueMode = session?.mode === 'continue'
  // IDs of stations that were pre-filled from the previous round (they already have startTime set)
  const sessionStationIds = new Set(session?.stations.map((s) => s.config.id) ?? [])
  // Previous round schedule — needed for inherit-end-time option
  const parentSchedule = useSchedule(isContinueMode ? session?.parentScheduleId : undefined)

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

    const today = localToday()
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
    return <Step1NoGroups onBack={() => navigate('/')} total={totalSteps} />
  }

  return (
    <Screen>
      <StepHeader step={1} total={totalSteps} title="הגדרת עמדות" />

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

      {/* Station names, all in one card so a few posts fit without scrolling */}
      <Card className="flex flex-col gap-3">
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
      </Card>

      <BottomBar error={error}>
        <Button
          variant="secondary"
          size="lg"
          icon={ChevronRight}
          className="flex-1"
          onClick={() => {
            if (isShortList) setShortListSession(null)
            navigate('/')
          }}
        >
          חזרה
        </Button>
        <Button size="lg" iconEnd={ChevronLeft} className="flex-[2]" onClick={handleNext}>
          הבא
        </Button>
      </BottomBar>
    </Screen>
  )
}
