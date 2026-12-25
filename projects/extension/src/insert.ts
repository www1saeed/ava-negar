import { isWithinSentence } from '../../../src/app/features/transcriber/insertion';

/** Text fields the add-on can write into: text inputs, textareas and editable elements. */
export type EditableTarget = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

const TEXT_INPUTS = new Set(['text', 'search', 'url', 'email', 'tel', '']);

/** The editable element itself, or null for anything else (buttons, checkboxes, read-only fields). */
export function editableTarget(el: Element | null): EditableTarget | null {
  if (!el) return null;
  if (el instanceof HTMLTextAreaElement) return el.readOnly || el.disabled ? null : el;
  if (el instanceof HTMLInputElement) {
    const type = (el.getAttribute('type') ?? '').toLowerCase();
    return TEXT_INPUTS.has(type) && !el.readOnly && !el.disabled ? el : null;
  }
  if (el instanceof HTMLElement && el.isContentEditable) return el;
  return null;
}

/** The focused editable element, also inside open shadow roots (web components). */
export function focusedEditable(doc: Document): EditableTarget | null {
  let el: Element | null = doc.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return editableTarget(el);
}

/**
 * Inserts dictated text at the cursor of a field, as typing would: the page sees an input event
 * and Ctrl+Z undoes it where the browser supports that. A space separates it from a word right
 * before the cursor. With `addedEnd` the last mark is not the speaker's: it goes where it would cut a
 * sentence in two, and a field of one line (search, name) gets at most a question mark.
 */
export function insertText(target: EditableTarget, text: string, addedEnd = false): void {
  if (!text) return;
  const doc = target.ownerDocument;
  // Focusing may move the selection: keep the place in an editable element.
  const saved = doc.getSelection()?.rangeCount
    ? doc.getSelection()!.getRangeAt(0).cloneRange()
    : null;
  target.focus({ preventScroll: true });
  if (saved && !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
    if (target.contains(saved.commonAncestorContainer)) {
      doc.getSelection()!.removeAllRanges();
      doc.getSelection()!.addRange(saved);
    }
  }
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? start;
    const oneLine = target instanceof HTMLInputElement;
    const within = isWithinSentence(target.value, { start, end });
    const piece = spaced(
      target.value.slice(0, start),
      addedEnd ? withoutEnd(text, oneLine, within) : text,
    );
    // execCommand keeps the browser's undo history; setRangeText is the fallback.
    if (!tryExecInsert(doc, piece)) {
      target.setRangeText(piece, start, end, 'end');
      target.dispatchEvent(
        new InputEvent('input', { bubbles: true, inputType: 'insertText', data: piece }),
      );
    }
    return;
  }
  const selection = doc.getSelection();
  const before = selection?.rangeCount ? textBefore(target, selection.getRangeAt(0)) : '';
  const within = !!selection?.rangeCount && cutsSentence(selection.getRangeAt(0));
  const piece = spaced(before, addedEnd ? withoutEnd(text, false, within) : text);
  if (!tryExecInsert(doc, piece)) {
    const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const node = doc.createTextNode(piece);
    if (range && target.contains(range.commonAncestorContainer)) {
      range.deleteContents();
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
    } else {
      target.append(node);
    }
    target.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText', data: piece }),
    );
  }
}

function withoutEnd(text: string, oneLine: boolean, within: boolean): string {
  return within ? text.replace(/[.،؟]$/u, '') : oneLine ? text.replace(/[.،]$/u, '') : text;
}

/** Looks only at the same piece of text: the next one may be another paragraph. */
function cutsSentence({ startContainer, startOffset, endContainer, endOffset }: Range): boolean {
  const before = startContainer instanceof Text ? startContainer.data.slice(0, startOffset) : '';
  const after = endContainer instanceof Text ? endContainer.data.slice(endOffset) : '';
  return isWithinSentence(before + after, { start: before.length, end: before.length });
}

function spaced(before: string, text: string): string {
  return before && !/\s$/u.test(before) ? ' ' + text : text;
}

function textBefore(target: HTMLElement, range: Range): string {
  const r = range.cloneRange();
  r.selectNodeContents(target);
  r.setEnd(range.startContainer, range.startOffset);
  return r.toString();
}

function tryExecInsert(doc: Document, text: string): boolean {
  try {
    // Deprecated but the only way to keep the undo history; false where it is not supported.
    return typeof doc.execCommand === 'function' && doc.execCommand('insertText', false, text);
  } catch {
    return false;
  }
}
