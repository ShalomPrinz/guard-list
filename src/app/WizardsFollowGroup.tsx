import { useLocation } from 'react-router-dom'
import { toast } from 'react-toastify'
import { useGroup } from '../features/groups/hooks/useGroups'
import { useNameChanges } from '../features/schedule/hooks/useNameChanges'
import { followNames } from '../features/schedule/logic/nameChanges'
import { useWizard } from '../features/schedule/WizardContext'
import { useShortListWizard } from '../features/short-list/ShortListWizardContext'

/**
 * Renders nothing. While a list is being made, takes whoever is removed from the group on another phone
 * out of it, and says so; the name draw and the wizard keep their people by name.
 */
export default function WizardsFollowGroup() {
  const { pathname } = useLocation()
  const { session, updateStations } = useWizard()
  const { session: draw, setSession: setDraw } = useShortListWizard()
  const isWizard = pathname.startsWith('/schedule/new/')
  const isDraw = pathname.startsWith('/short-list/')
  const group = useGroup(isWizard ? session?.groupId : isDraw ? draw?.groupId : undefined)

  useNameChanges(group, (changes) => {
    for (const [name, newName] of changes) {
      if (newName === null) toast.info(`"${name}" כבר לא בקבוצה`)
    }
    if (isWizard && session) {
      updateStations(
        session.stations.map((st) => ({
          ...st,
          participants: followNames(st.participants, changes),
        })),
      )
    } else if (isDraw && draw) {
      const people = draw.drawOrder.map((name) => ({ name }))
      setDraw({ ...draw, drawOrder: followNames(people, changes).map((p) => p.name) })
    }
  })
  return null
}
