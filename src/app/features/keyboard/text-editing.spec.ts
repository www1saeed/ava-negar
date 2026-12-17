import {
  backspaceIn,
  deleteBackward,
  insertInto,
  transformSelection,
  typeInto,
} from './text-editing';
import { toggleDigits, ZWNJ } from './persian-layout';

describe('insertInto', () => {
  it('inserts at the cursor', () => {
    expect(insertInto({ value: 'سلام', start: 2, end: 2 }, 'X')).toEqual({
      value: 'سلXام',
      start: 3,
      end: 3,
    });
  });

  it('replaces the selection', () => {
    expect(insertInto({ value: 'می شود', start: 2, end: 3 }, ZWNJ)).toEqual({
      value: `می${ZWNJ}شود`,
      start: 3,
      end: 3,
    });
  });
});

describe('deleteBackward', () => {
  it('deletes the character before the cursor', () => {
    expect(deleteBackward({ value: 'ابپ', start: 2, end: 2 })).toEqual({
      value: 'اپ',
      start: 1,
      end: 1,
    });
  });

  it('deletes the selection', () => {
    expect(deleteBackward({ value: 'ابپت', start: 1, end: 3 })).toEqual({
      value: 'ات',
      start: 1,
      end: 1,
    });
  });

  it('does nothing at the start', () => {
    const state = { value: 'اب', start: 0, end: 0 };
    expect(deleteBackward(state)).toBe(state);
  });

  it('deletes a whole surrogate pair', () => {
    expect(deleteBackward({ value: 'a😀', start: 3, end: 3 })).toEqual({
      value: 'a',
      start: 1,
      end: 1,
    });
  });
});

describe('editing a textarea', () => {
  let field: HTMLTextAreaElement;
  let inputs: number;

  beforeEach(() => {
    field = document.createElement('textarea');
    document.body.append(field);
    inputs = 0;
    field.addEventListener('input', () => inputs++);
  });

  afterEach(() => field.remove());

  it('types at the cursor and reports the change as input', () => {
    field.value = 'میشود';
    field.setSelectionRange(2, 2);
    typeInto(field, ZWNJ);
    expect(field.value).toBe(`می${ZWNJ}شود`);
    expect(field.selectionStart).toBe(3);
    expect(inputs).toBe(1);
    expect(document.activeElement).toBe(field);
  });

  it('backspaces', () => {
    field.value = 'سلام';
    field.setSelectionRange(4, 4);
    backspaceIn(field);
    expect(field.value).toBe('سلا');
    expect(inputs).toBe(1);
  });

  it('converts the digits of the selection, or of the whole text', () => {
    field.value = 'سال 1403 و ۲۰۲۴';
    field.setSelectionRange(4, 8);
    transformSelection(field, toggleDigits);
    expect(field.value).toBe('سال ۱۴۰۳ و ۲۰۲۴');
    expect([field.selectionStart, field.selectionEnd]).toEqual([4, 8]);

    field.setSelectionRange(0, 0);
    transformSelection(field, toggleDigits);
    expect(field.value).toBe('سال 1403 و 2024');
  });
});
