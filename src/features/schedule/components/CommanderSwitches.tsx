import type { CommanderChoice, CommanderRank, Member } from '../../../shared/types'
import Switch from '../../../shared/ui/Switch'
import { chooseCommander, chooseRank, commandersAtBase, guards, isRankOn } from '../logic/guardPool'

const RANKS: { rank: CommanderRank; label: string }[] = [
  { rank: 'platoon-commander', label: 'גם מפקדי המחלקה שומרים' },
  { rank: 'sergeant', label: 'גם הסמלים שומרים' },
]

/**
 * Step 2's switch for each commander rank the group has at base: a lone commander goes by name,
 * and a rank of several opens, while on, to a small switch for each of them.
 */
export default function CommanderSwitches({
  members,
  choice,
  onChange,
}: {
  members: Member[]
  choice: CommanderChoice
  onChange: (choice: CommanderChoice) => void
}) {
  return RANKS.map(({ rank, label }) => {
    const commanders = commandersAtBase(members, rank)
    if (commanders.length === 0) return null
    const [first] = commanders
    const alone = commanders.length === 1
    const on = alone ? guards(first, choice) : isRankOn(members, rank, choice)
    return (
      <div key={rank} data-field="commanders" className="py-1">
        <Switch
          label={alone ? `גם ${first.name} שומר` : label}
          checked={on}
          onChange={(next) =>
            onChange(
              alone
                ? chooseCommander(first.id, next, choice)
                : chooseRank(members, rank, next, choice),
            )
          }
        />
        {!alone && on && (
          <div
            role="group"
            aria-label={label}
            className="mb-2 ms-1 animate-fadein border-s-2 border-line ps-3"
          >
            {commanders.map((m) => (
              <Switch
                key={m.id}
                small
                label={m.name}
                checked={guards(m, choice)}
                onChange={(next) => onChange(chooseCommander(m.id, next, choice))}
              />
            ))}
          </div>
        )}
      </div>
    )
  })
}
