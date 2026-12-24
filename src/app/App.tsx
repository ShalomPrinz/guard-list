import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ToastContainer } from 'react-toastify'
import { WizardProvider } from '../features/schedule/WizardContext'
import { ShortListWizardProvider } from '../features/short-list/ShortListWizardContext'
import { syncFromCloud } from '../services/syncFromCloud'
import { getUsername } from '../services/userStorage'
import UsernameGate from './UsernameGate'
import Layout from './Layout'
import HomeScreen from './HomeScreen'
import GroupEditScreen from '../features/groups/screens/GroupEditScreen'
import Step1_Stations from '../features/schedule/screens/Step1_Stations'
import Step2_Time from '../features/schedule/screens/Step2_Time'
import Step3_Order from '../features/schedule/screens/Step3_Order'
import Step4_Review from '../features/schedule/screens/Step4_Review'
import ResultScreen from '../features/schedule/screens/ResultScreen'
import ContinueRoundScreen from '../features/schedule/screens/ContinueRoundScreen'
import StatisticsScreen from '../features/statistics/screens/StatisticsScreen'
import ParticipantHistoryScreen from '../features/statistics/screens/ParticipantHistoryScreen'
import StandbyScreen from '../features/standby/screens/StandbyScreen'
import UniteScreen from '../features/schedule/screens/UniteScreen'
import UniteListPickerScreen from '../features/schedule/screens/UniteListPickerScreen'
import CitationsScreen from '../features/citations/screens/CitationsScreen'
import SharingCenterScreen from '../features/citations/screens/SharingCenterScreen'
import CommandersSelectScreen from '../features/groups/screens/CommandersSelectScreen'
import ShortListStep2 from '../features/short-list/screens/ShortListStep2'
import FallbackScreen from './FallbackScreen'
import { useFieldAboveKeyboard } from '../shared/hooks/useFieldAboveKeyboard'
import GuestCitationsScreen from '../features/citations/screens/GuestCitationsScreen'

function AuthenticatedApp() {
  const [hasUsername, setHasUsername] = useState(() => getUsername() !== null)

  useEffect(() => {
    if (hasUsername) {
      void syncFromCloud()
    }
  }, [hasUsername])

  if (!hasUsername) {
    return <UsernameGate onConfirmed={() => setHasUsername(true)} />
  }

  return (
    <>
      <ToastContainer position="top-right" rtl={true} theme="colored" closeOnClick />
      <WizardProvider>
        <ShortListWizardProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomeScreen />} />
              <Route path="/group/:groupId/edit" element={<GroupEditScreen />} />
              <Route path="/group/:groupId/commanders" element={<CommandersSelectScreen />} />
              <Route path="/schedule/new/step1" element={<Step1_Stations />} />
              <Route path="/schedule/new/step2" element={<Step2_Time />} />
              <Route path="/schedule/new/step3" element={<Step3_Order />} />
              <Route path="/schedule/new/step4" element={<Step4_Review />} />
              <Route path="/schedule/:scheduleId/result" element={<ResultScreen />} />
              <Route path="/schedule/:scheduleId/continue" element={<ContinueRoundScreen />} />
              <Route
                path="/schedule/:scheduleId/unite-picker"
                element={<UniteListPickerScreen />}
              />
              <Route
                path="/schedule/:scheduleId/unite/:targetScheduleId"
                element={<UniteScreen />}
              />
              <Route path="/statistics" element={<StatisticsScreen />} />
              <Route path="/statistics/:participantName" element={<ParticipantHistoryScreen />} />
              <Route path="/standby" element={<StandbyScreen />} />
              <Route path="/citations" element={<CitationsScreen />} />
              <Route path="/sharing-center" element={<SharingCenterScreen />} />
              <Route path="/short-list/step1/:groupId" element={<Step1_Stations />} />
              <Route path="/short-list/step2" element={<ShortListStep2 />} />
              <Route path="/fallback" element={<FallbackScreen />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </ShortListWizardProvider>
      </WizardProvider>
    </>
  )
}

export default function App() {
  useFieldAboveKeyboard()

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/guest/:username" element={<GuestCitationsScreen />} />
        <Route path="*" element={<AuthenticatedApp />} />
      </Routes>
    </BrowserRouter>
  )
}
