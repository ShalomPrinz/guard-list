type TextField = HTMLInputElement | HTMLTextAreaElement

/** Sets the cursor after the last character and scrolls a long text down to it. */
function moveCursorToEnd(field: TextField): void {
  const { value } = field
  if (field.type === 'number') {
    // A number field has no selection to set, but a new value puts the cursor after it.
    field.value = ''
    field.value = value
    return
  }
  field.setSelectionRange(value.length, value.length)
  field.scrollTop = field.scrollHeight
}

/** A `ref` for a field with `autoFocus`: opens it with the cursor after what is already there. */
export function cursorAtEnd(field: TextField | null): void {
  if (field && field === document.activeElement) moveCursorToEnd(field)
}
