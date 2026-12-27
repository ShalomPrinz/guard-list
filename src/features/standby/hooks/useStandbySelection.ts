import { useState, useEffect } from 'react'
import { useGroups } from '../../groups/hooks/useGroups'
import { isCommander, isWarrior } from '../../groups/logic/roles'
import type { Member } from '../../../shared/types'
import {
  type Availability,
  type AvailabilityOverrides,
  areAllSelected,
  effectiveAvailability,
  initialSelectedNames,
  orderedSelectedWarriorNames,
} from '../logic/standbyMembers'

/** Group choice, warrior/commander selection and session-only availability overrides. */
export function useStandbySelection() {
  const groups = useGroups()
  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => groups[0]?.id ?? '')
  const [selectedNames, setSelectedNames] = useState<Set<string>>(new Set())
  const [selectedCommanderId, setSelectedCommanderId] = useState<string | null>(null)
  // Session-only availability overrides — does NOT modify saved group in localStorage
  const [localAvailabilityById, setLocalAvailabilityById] = useState<AvailabilityOverrides>({})

  const group = groups.find((g) => g.id === selectedGroupId)

  function getMemberAvailability(member: Member): Availability {
    return effectiveAvailability(member, localAvailabilityById)
  }

  const allMembers: Member[] = [...(group?.members ?? [])]
  const commanders = allMembers.filter(isCommander)
  const warriors = allMembers.filter(isWarrior)
  const baseWarriors = warriors.filter((m) => getMemberAvailability(m) === 'base')

  // Initialize selected names and reset overrides when group changes
  // Selection resets only when the chosen group changes, not when a sync rewrites the groups
  useEffect(() => {
    setLocalAvailabilityById({})
    setSelectedCommanderId(null)
    const currentGroup = groups.find((g) => g.id === selectedGroupId)
    setSelectedNames(new Set(initialSelectedNames(currentGroup?.members ?? [])))
  }, [selectedGroupId]) // eslint-disable-line react-hooks/exhaustive-deps -- intentional: reset on group change only, see above

  function toggleMember(name: string) {
    setSelectedNames((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  /** Picks a commander in place of the previous one; the one already picked is cleared. */
  function toggleCommander(memberId: string) {
    setSelectedCommanderId((prev) => (prev === memberId ? null : memberId))
  }

  function selectAll() {
    setSelectedNames(new Set(baseWarriors.map((m) => m.name)))
  }

  function deselectAll() {
    setSelectedNames(new Set())
  }

  function handleLocalAvailabilityToggle(memberId: string, newStatus: Availability) {
    setLocalAvailabilityById((prev) => ({ ...prev, [memberId]: newStatus }))
    const member = allMembers.find((m) => m.id === memberId)
    if (!member) return
    if (newStatus === 'home') {
      // Deselect warrior checkbox
      setSelectedNames((prev) => {
        const next = new Set(prev)
        next.delete(member.name)
        return next
      })
      // Deselect commander if they become home
      if (selectedCommanderId === memberId) {
        setSelectedCommanderId(null)
      }
    }
  }

  const commanderName = selectedCommanderId
    ? allMembers.find((m) => m.id === selectedCommanderId)?.name
    : undefined

  return {
    groups,
    group,
    selectedGroupId,
    setSelectedGroupId,
    commanders,
    warriors,
    baseWarriors,
    selectedNames,
    selectedCommanderId,
    toggleCommander,
    getMemberAvailability,
    toggleMember,
    selectAll,
    deselectAll,
    handleLocalAvailabilityToggle,
    allWarriorsSelected: areAllSelected(baseWarriors, selectedNames),
    orderedSelectedWarriors: orderedSelectedWarriorNames(
      allMembers,
      localAvailabilityById,
      selectedNames,
    ),
    commanderName,
  }
}
