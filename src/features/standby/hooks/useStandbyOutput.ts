import { useState } from 'react'

/** Preview edit state, copy feedback and the share actions for the generated text. */
export function useStandbyOutput(whatsappText: string) {
  const [copied, setCopied] = useState(false)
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

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(displayedText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // clipboard not available
    }
  }

  function handleWhatsApp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(displayedText)}`, '_blank')
  }

  return {
    copied,
    isEditing,
    editDraft,
    setEditDraft,
    customText,
    displayedText,
    startEdit,
    confirmEdit,
    cancelEdit,
    revertText,
    handleCopy,
    handleWhatsApp,
  }
}
