import { useSharedGroup } from '../hooks/useSharedGroup'

/** The end of a shared group's line on Home; nothing for a group that is only here. */
export default function ShareMark({ groupId }: { groupId: string }) {
  const { isShared, isOut, isStuck, others } = useSharedGroup(groupId)
  if (!isShared || (others.length === 0 && !isOut)) return null
  if (isOut) return <span className="text-warning-text"> · השיתוף נותק</span>
  return <> · {isStuck ? 'ממתינה לחיבור' : 'משותפת'}</>
}
