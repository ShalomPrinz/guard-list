import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatStandbyText } from '../logic/standbyText'
import { useStandbySelection } from '../hooks/useStandbySelection'
import { useStandbyNote } from '../hooks/useStandbyNote'
import { useStandbyOutput } from '../hooks/useStandbyOutput'
import GroupPicker from '../components/GroupPicker'
import HeadlineSection from '../components/HeadlineSection'
import NoteSection from '../components/NoteSection'
import CommanderSection from '../components/CommanderSection'
import WarriorSection from '../components/WarriorSection'
import PageHeader from '../../../shared/ui/PageHeader'
import ShareBar from '../../../shared/ui/ShareBar'
import WhatsAppPreview from '../../../shared/ui/WhatsAppPreview'
import Screen from '../../../shared/ui/Screen'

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
    <Screen>
      <PageHeader
        title="כיתת כוננות"
        subtitle={selection.groups.length === 1 ? selection.group?.name : undefined}
        onBack={() => navigate('/')}
      />

      <GroupPicker
        groups={selection.groups}
        selectedGroupId={selection.selectedGroupId}
        onSelect={selection.setSelectedGroupId}
      />

      <HeadlineSection
        title={title}
        onTitleChange={setTitle}
        noteSummary={note.timeNote ?? note.freetextBody}
      >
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
      </HeadlineSection>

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
        selectedCount={orderedSelectedWarriors.length}
        onToggleMember={selection.toggleMember}
        onSelectAll={selection.selectAll}
        onDeselectAll={selection.deselectAll}
        getMemberAvailability={selection.getMemberAvailability}
        onAvailabilityToggle={selection.handleLocalAvailabilityToggle}
      />

      {hasOutput && (
        <WhatsAppPreview
          caption="תצוגה מקדימה - כך זה ייראה בוואצאפ"
          text={output.displayedText}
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

      <ShareBar text={output.displayedText} disabled={!hasOutput} />
    </Screen>
  )
}
