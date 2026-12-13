import { useState, useEffect } from 'react'
import { getGroups } from '../../groups/storage/groups'
import type { Group, Member } from '../../../shared/types'
import {
  type Availability,
  type AvailabilityOverrides,
  areAllSelected,
  effectiveAvailability,
  initialSelectedNames,
  isCommander,
  isWarrior,
  orderedSelectedWarriorNames,
} from '../logic/standbyMembers'

/** Group choice, warrior/commander selection and session-only availability overrides. */
export function useStandbySelection() {
  const [groups] = useState<Group[]>(() => getGroups())
  const [selectedGroupId, setSelectedGroupId] = useState<string>(() => getGroups()[0]?.id ?? '')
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
  // groups is immutable after init, so only selectedGroupId is reactive
  useEffect(() => {
    setLocalAvailabilityById({})
    setSelectedCommanderId(null)
    const currentGroup = groups.find((g) => g.id === selectedGroupId)
    setSelectedNames(new Set(initialSelectedNames(currentGroup?.members ?? [])))
  }, [selectedGroupId]) // eslint-disable-line react-hooks/exhaustive-deps -- intentional: effect resets selection only when group changes; getGroupById is a stable import, not a reactive value

  function toggleMember(name: string) {
    setSelectedNames((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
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
    setSelectedCommanderId,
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
