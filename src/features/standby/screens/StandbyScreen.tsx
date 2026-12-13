import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatStandbyText } from '../logic/standbyText'
import { useStandbySelection } from '../hooks/useStandbySelection'
import { useStandbyNote } from '../hooks/useStandbyNote'
import { useStandbyOutput } from '../hooks/useStandbyOutput'
import GroupPicker from '../components/GroupPicker'
import NoteSection from '../components/NoteSection'
import CommanderSection from '../components/CommanderSection'
import WarriorSection from '../components/WarriorSection'
import WhatsAppPreview from '../components/WhatsAppPreview'
import ShareButtons from '../components/ShareButtons'

export { formatStandbyText }

export default function StandbyScreen() {
  const navigate = useNavigate()
  const selection = useStandbySelection()
  const [title, setTitle] = useState('כיתת כוננות')
  const note = useStandbyNote()

  const { commanders, orderedSelectedWarriors, commanderName } = selection
  const whatsappText = formatStandbyText(
    title,
    orderedSelectedWarriors,
    commanderName,
    note.timeNote,
    note.freetextBody,
  )
  const hasOutput = orderedSelectedWarriors.length > 0 || !!commanderName
  const output = useStandbyOutput(whatsappText)

  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
      <GroupPicker
        groups={selection.groups}
        group={selection.group}
        selectedGroupId={selection.selectedGroupId}
        onSelect={selection.setSelectedGroupId}
      />

      {/* Title input */}
      <div className="mb-4">
        <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          כותרת
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
        />
      </div>

      <NoteSection
        noteEnabled={note.noteEnabled}
        onNoteEnabledChange={note.setNoteEnabled}
        noteMode={note.noteMode}
        onNoteModeChange={note.setNoteMode}
        noteTime={note.noteTime}
        onNoteTimeChange={note.setNoteTime}
        noteText={note.noteText}
        onNoteTextChange={note.setNoteText}
      />

      {/* Commander section — shown only when group has commanders */}
      {commanders.length > 0 && (
        <CommanderSection
          commanders={commanders}
          selectedCommanderId={selection.selectedCommanderId}
          onSelectCommander={selection.setSelectedCommanderId}
          getMemberAvailability={selection.getMemberAvailability}
          onAvailabilityToggle={selection.handleLocalAvailabilityToggle}
        />
      )}

      <WarriorSection
        warriors={selection.warriors}
        hasCommanders={commanders.length > 0}
        hasBaseWarriors={selection.baseWarriors.length > 0}
        allWarriorsSelected={selection.allWarriorsSelected}
        selectedNames={selection.selectedNames}
        onToggleMember={selection.toggleMember}
        onSelectAll={selection.selectAll}
        onDeselectAll={selection.deselectAll}
        getMemberAvailability={selection.getMemberAvailability}
        onAvailabilityToggle={selection.handleLocalAvailabilityToggle}
      />

      {hasOutput && (
        <WhatsAppPreview
          displayedText={output.displayedText}
          isEditing={output.isEditing}
          editDraft={output.editDraft}
          onEditDraftChange={output.setEditDraft}
          isCustomized={output.customText !== undefined}
          onStartEdit={output.startEdit}
          onConfirmEdit={output.confirmEdit}
          onCancelEdit={output.cancelEdit}
          onRevert={output.revertText}
        />
      )}

      <ShareButtons
        hasOutput={hasOutput}
        copied={output.copied}
        onCopy={output.handleCopy}
        onWhatsApp={output.handleWhatsApp}
      />

      {/* Back button */}
      <button
        onClick={() => navigate('/')}
        className="w-full rounded-2xl border border-gray-300 py-3 text-sm text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
      >
        ← חזרה לדף הבית
      </button>
    </div>
  )
}
