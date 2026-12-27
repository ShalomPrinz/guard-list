import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft, Dices } from 'lucide-react'
import { useGroups } from '../../groups/hooks/useGroups'
import Step1GroupSelector from '../../schedule/components/Step1GroupSelector'
import { ALL_HOME_ERROR } from '../../schedule/logic/stationForms'
import { useShortListWizard } from '../ShortListWizardContext'
import DrawnNames from '../components/DrawnNames'
import WarriorCountField from '../components/WarriorCountField'
import {
  drawFrom,
  drawnNames,
  formatDrawForWhatsApp,
  maxWarriors,
  newDraw,
  warriorCount,
} from '../logic/nameDraw'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Field from '../../../shared/ui/Field'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'
import WhatsAppButton from '../../../shared/ui/WhatsAppButton'

export default function NameDrawScreen() {
  const navigate = useNavigate()
  const { groupId } = useParams<{ groupId: string }>()
  const { session, setSession } = useShortListWizard()
  const groups = useGroups()
  const [draw, setDraw] = useState(0)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    const group = groups.find((g) => g.id === groupId) ?? groups[0]
    if (!session && group) setSession(newDraw(group))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- intentional: opens the draw once; "חזרה" clears the session on its way out

  if (groups.length === 0) {
    return <NotFound message="אין קבוצות שמורות." onHome={() => navigate('/')} />
  }
  if (!session) return null

  const { stations } = session
  const single = stations.length === 1 // only a list saved in the past has more
  const names = drawnNames(session)
  const nobody = maxWarriors(session) === 0

  function drawAgain(fromGroupId: string) {
    if (!session) return
    setSession(
      drawFrom(
        session,
        groups.find((g) => g.id === fromGroupId),
      ),
    )
    setDraw((n) => n + 1)
  }

  return (
    <Screen>
      <PageHeader
        title="הגרלת שמות"
        onBack={() => {
          setSession(null)
          navigate('/')
        }}
      />

      <Step1GroupSelector groups={groups} selectedGroupId={session.groupId} onChange={drawAgain} />

      {stations.map((station, si) => (
        <Field
          key={station.id}
          label={single ? 'עמדה / אחריות' : `עמדה / אחריות ${si + 1}`}
          value={station.name}
          onChange={(e) =>
            setSession({
              ...session,
              stations: stations.map((st, i) => (i === si ? { ...st, name: e.target.value } : st)),
            })
          }
          placeholder="למשל: ש״ג"
          className="mb-6"
        />
      ))}

      {nobody ? (
        <p className="text-base text-warning-text">{ALL_HOME_ERROR}</p>
      ) : (
        <>
          <WarriorCountField
            key={session.groupId}
            label={single ? 'מספר לוחמים' : 'מספר לוחמים לעמדה'}
            value={warriorCount(session)}
            max={maxWarriors(session)}
            onChange={(numberOfWarriors) => setSession({ ...session, numberOfWarriors })}
          />
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-fg">עלו בהגרלה</h2>
            <Button variant="secondary" icon={Dices} onClick={() => drawAgain(session.groupId)}>
              הגרלה מחדש
            </Button>
          </div>
          <div className="flex flex-col gap-4">
            {stations.map((station, si) => (
              <section key={station.id}>
                {!single && (
                  <h3 className="mb-1.5 text-sm font-medium text-fg-muted">
                    {station.name.trim() || `עמדה ${si + 1}`}
                  </h3>
                )}
                <DrawnNames names={names[si]} draw={draw} />
              </section>
            ))}
          </div>
        </>
      )}

      <BottomBar>
        <WhatsAppButton
          text={formatDrawForWhatsApp(session)}
          size="lg"
          disabled={nobody}
          className="flex-1 !gap-2 !px-2"
        />
        <Button
          size="lg"
          iconEnd={ChevronLeft}
          disabled={nobody}
          className="flex-1 !gap-2 !px-2"
          onClick={() => navigate('/short-list/step2')}
        >
          רשימת שמירה
        </Button>
      </BottomBar>
    </Screen>
  )
}
