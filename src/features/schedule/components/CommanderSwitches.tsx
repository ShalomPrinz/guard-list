import type { CommanderRank, Member } from '../../../shared/types'
import Switch from '../../../shared/ui/Switch'
import { countAtBase } from '../logic/guardPool'

const RANKS: { rank: CommanderRank; one: string; many: string }[] = [
  {
    rank: 'platoon-commander',
    one: 'גם מפקד המחלקה שומר',
    many: 'גם מפקדי המחלקה שומרים',
  },
  { rank: 'sergeant', one: 'גם הסמל שומר', many: 'גם הסמלים שומרים' },
]

/** Step 2's switch for each commander rank the group has at base: on when that rank guards. */
export default function CommanderSwitches({
  members,
  commandersOut,
  onChange,
}: {
  members: Member[]
  commandersOut: CommanderRank[]
  onChange: (commandersOut: CommanderRank[]) => void
}) {
  return RANKS.map(({ rank, one, many }) => {
    const count = countAtBase(members, rank)
    if (count === 0) return null
    const others = commandersOut.filter((r) => r !== rank)
    return (
      <div key={rank} data-field="commanders" className="py-1">
        <Switch
          label={count === 1 ? one : many}
          checked={!commandersOut.includes(rank)}
          onChange={(on) => onChange(on ? others : [...others, rank])}
        />
      </div>
    )
  })
}
