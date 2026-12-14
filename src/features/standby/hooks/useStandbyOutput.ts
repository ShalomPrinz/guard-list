import { useState } from 'react'

/** Preview edit state for the generated text; copying and sharing live in the shared ShareBar. */
export function useStandbyOutput(whatsappText: string) {
  const [isEditing, setIsEditing] = useState(false)
  const [editDraft, setEditDraft] = useState('')
  const [customText, setCustomText] = useState<string | undefined>(undefined)

  const displayedText = customText ?? whatsappText

  function startEdit() {
    setEditDraft(displayedText)
    setIsEditing(true)
  }

  function confirmEdit() {
    setCustomText(editDraft)
    setIsEditing(false)
  }

  function cancelEdit() {
    setIsEditing(false)
  }

  function revertText() {
    setCustomText(undefined)
  }

  return {
    isEditing,
    editDraft,
    setEditDraft,
    customText,
    displayedText,
    startEdit,
    confirmEdit,
    cancelEdit,
    revertText,
  }
}
