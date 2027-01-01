import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { ToastContainer } from 'react-toastify'
import { WizardProvider } from '../features/schedule/WizardContext'
import { ShortListWizardProvider } from '../features/short-list/ShortListWizardContext'
import { watchBackup } from '../services/backupSync'
import { syncFromCloud } from '../services/syncFromCloud'
import { getUsername } from '../services/userStorage'
import { isPhoneBrowser, offerIdentity } from '../services/installHandoff'
import { keepAppOffline } from '../services/worker'
import UsernameGate from './UsernameGate'
import WizardsFollowGroup from './WizardsFollowGroup'
import OpenTappedBirthday from './OpenTappedBirthday'
import Layout from './Layout'
import HomeScreen from './HomeScreen'
import GroupEditScreen from '../features/groups/screens/GroupEditScreen'
import BirthdayMessageScreen from '../features/groups/screens/BirthdayMessageScreen'
import Step1_Stations from '../features/schedule/screens/Step1_Stations'
import Step2_Time from '../features/schedule/screens/Step2_Time'
import Step3_Order from '../features/schedule/screens/Step3_Order'
import Step4_Review from '../features/schedule/screens/Step4_Review'
import ResultScreen from '../features/schedule/screens/ResultScreen'
import SwapScreen from '../features/schedule/screens/SwapScreen'
import ContinueRoundScreen from '../features/schedule/screens/ContinueRoundScreen'
import StatisticsScreen from '../features/statistics/screens/StatisticsScreen'
import ParticipantHistoryScreen from '../features/statistics/screens/ParticipantHistoryScreen'
import UniteScreen from '../features/schedule/screens/UniteScreen'
import UniteListPickerScreen from '../features/schedule/screens/UniteListPickerScreen'
import CitationsScreen from '../features/citations/screens/CitationsScreen'
import JoinCollectionScreen from '../features/citations/screens/JoinCollectionScreen'
import { useCollectionAutoSync } from '../features/citations/hooks/useSharedCollection'
import OpenInAppHint from '../features/shared-group/components/OpenInAppHint'
import JoinGroupScreen from '../features/shared-group/screens/JoinGroupScreen'
import { parseShares, SHARES_KEY } from '../features/shared-group/storage/shares'
import { useStoredValue } from '../shared/store/useStoredValue'
import { useSharedGroupSync } from '../features/shared-group/hooks/useSharedGroup'
import { useBirthdayPushSync } from '../features/birthday-push/hooks/useBirthdayPush'
import { removeOldSharingKeys } from '../features/citations/storage/citationShare'
import CommandersSelectScreen from '../features/groups/screens/CommandersSelectScreen'
import BirthdaysScreen from '../features/groups/screens/BirthdaysScreen'
import NameDrawScreen from '../features/short-list/screens/NameDrawScreen'
import ShortListStep2 from '../features/short-list/screens/ShortListStep2'
import FallbackScreen from './FallbackScreen'
import { useFieldAboveKeyboard } from '../shared/hooks/useFieldAboveKeyboard'
import GuestCitationsScreen from '../features/citations/screens/GuestCitationsScreen'

const idsOfShares = (raw: string | null) =>
  Object.values(parseShares(raw))
    .flatMap((s) => (s.left || s.out || s.creating ? [] : s.shareId))
    .join()

/** Renders nothing: it lives past the username gate, as the sync needs a username. */
function BackgroundSync() {
  useCollectionAutoSync()
  useSharedGroupSync()
  useBirthdayPushSync()
  useEffect(watchBackup, [])
  // Again on entering a shared group, or an app added right after it would come without it
  const sharedIds = useStoredValue(SHARES_KEY, idsOfShares)
  useEffect(offerIdentity, [sharedIds])
  return null
}

/** What someone new was invited to, by the page the link opens. */
const INVITATIONS: Record<string, string | undefined> = {
  '/join': 'הוזמנת לאוסף ציטוטים משותף. בחר שם משתמש כדי להצטרף',
  '/join-group': 'הזמינו אותך לקבוצה משותפת. בחר שם משתמש כדי להצטרף',
}

function AuthenticatedApp() {
  const { pathname } = useLocation()
  const [hasUsername, setHasUsername] = useState(() => getUsername() !== null)

  useEffect(keepAppOffline, [])

  useEffect(() => {
    if (hasUsername) {
      removeOldSharingKeys()
      void syncFromCloud()
    }
  }, [hasUsername])

  if (!hasUsername) {
    return (
      <UsernameGate
        intro={INVITATIONS[pathname]}
        hint={pathname === '/join-group' && isPhoneBrowser() && <OpenInAppHint />}
        onConfirmed={() => setHasUsername(true)}
      />
    )
  }

  return (
    <>
      <ToastContainer position="top-right" rtl={true} theme="colored" closeOnClick />
      <BackgroundSync />
      <WizardProvider>
        <ShortListWizardProvider>
          <WizardsFollowGroup />
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomeScreen />} />
              <Route path="/group/:groupId/edit" element={<GroupEditScreen />} />
              <Route path="/group/:groupId/commanders" element={<CommandersSelectScreen />} />
              <Route path="/group/:groupId/birthdays" element={<BirthdaysScreen />} />
              <Route path="/group/:groupId/message/:memberId" element={<BirthdayMessageScreen />} />
              <Route path="/schedule/new/step1" element={<Step1_Stations />} />
              <Route path="/schedule/new/step2" element={<Step2_Time />} />
              <Route path="/schedule/new/step3" element={<Step3_Order />} />
              <Route path="/schedule/new/step4" element={<Step4_Review />} />
              <Route path="/schedule/:scheduleId/result" element={<ResultScreen />} />
              <Route path="/schedule/:scheduleId/swap" element={<SwapScreen />} />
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
              <Route path="/citations" element={<CitationsScreen />} />
              <Route path="/join" element={<JoinCollectionScreen />} />
              <Route path="/join-group" element={<JoinGroupScreen />} />
              {/* The page that shared citations before; its links are still around */}
              <Route
                path="/sharing-center"
                element={<Navigate to="/citations" replace state={{ tab: 'shared' }} />}
              />
              <Route path="/short-list/step1/:groupId" element={<NameDrawScreen />} />
              <Route path="/short-list/step2" element={<ShortListStep2 />} />
              <Route path="/fallback" element={<FallbackScreen />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
          <OpenTappedBirthday />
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
