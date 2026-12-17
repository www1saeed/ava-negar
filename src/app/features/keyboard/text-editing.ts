/** The state of a text field: its value and the selection (equal ends mean a cursor). */
export interface TextState {
  readonly value: string;
  readonly start: number;
  readonly end: number;
}

/** Puts text in place of the selection; the cursor lands after it. */
export function insertInto(state: TextState, text: string): TextState {
  const value = state.value.slice(0, state.start) + text + state.value.slice(state.end);
  const cursor = state.start + text.length;
  return { value, start: cursor, end: cursor };
}

/** Backspace: deletes the selection, or the character (a whole surrogate pair) before the cursor. */
export function deleteBackward(state: TextState): TextState {
  if (state.start !== state.end) return insertInto(state, '');
  if (state.start === 0) return state;
  const before = state.value.slice(0, state.start);
  const last = Array.from(before).pop() ?? '';
  return insertInto({ ...state, start: state.start - last.length }, '');
}

type Field = HTMLTextAreaElement | HTMLInputElement;

const stateOf = (field: Field): TextState => ({
  value: field.value,
  start: field.selectionStart ?? field.value.length,
  end: field.selectionEnd ?? field.value.length,
});

/** Writes a new state and tells Angular (and anyone else listening) through an input event. */
function apply(field: Field, next: TextState): void {
  field.value = next.value;
  field.setSelectionRange(next.start, next.end);
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * The browser's own editing command keeps undo (Ctrl+Z) working and fires the input event itself.
 * Where it is missing (jsdom, very old browsers) the text is edited by hand instead.
 */
function nativeEdit(field: Field, command: 'insertText' | 'delete', text?: string): boolean {
  if (field.ownerDocument.activeElement !== field) field.focus();
  try {
    return field.ownerDocument.execCommand?.(command, false, text) === true;
  } catch {
    return false;
  }
}

/** Types text at the cursor of a field, replacing the selection, as a real key would. */
export function typeInto(field: Field, text: string): void {
  if (!nativeEdit(field, 'insertText', text)) apply(field, insertInto(stateOf(field), text));
}

/** Backspace in a field. */
export function backspaceIn(field: Field): void {
  const state = stateOf(field);
  if (state.start === 0 && state.end === 0) return;
  if (!nativeEdit(field, 'delete')) apply(field, deleteBackward(state));
}

/** Rewrites the selection, or the whole text when nothing is selected, keeping it selected. */
export function transformSelection(field: Field, transform: (text: string) => string): void {
  const state = stateOf(field);
  const whole = state.start === state.end;
  const start = whole ? 0 : state.start;
  const end = whole ? state.value.length : state.end;
  const replaced = transform(state.value.slice(start, end));
  if (replaced === state.value.slice(start, end)) return;
  field.setSelectionRange(start, end);
  if (!nativeEdit(field, 'insertText', replaced)) {
    apply(field, insertInto({ value: state.value, start, end }, replaced));
  }
  field.setSelectionRange(start, start + replaced.length);
}
