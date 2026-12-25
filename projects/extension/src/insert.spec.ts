import { editableTarget, focusedEditable, insertText } from './insert';

describe('insertText', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('inserts at the cursor of a textarea with a space after a word, and fires input', () => {
    document.body.innerHTML = '<textarea>سلام دنیا</textarea>';
    const area = document.querySelector('textarea')!;
    area.setSelectionRange(4, 4);
    const inputs: string[] = [];
    area.addEventListener('input', (e) => inputs.push((e as InputEvent).data ?? ''));
    insertText(area, 'خوب');
    expect(area.value).toBe('سلام خوب دنیا');
    expect(inputs).toEqual([' خوب']);
    expect(area.selectionStart).toBe(8);
  });

  it('adds no space at the start or after a space', () => {
    document.body.innerHTML = '<input value="">';
    const input = document.querySelector('input')!;
    insertText(input, 'سلام');
    expect(input.value).toBe('سلام');
    input.value = 'سلام ';
    input.setSelectionRange(5, 5);
    insertText(input, 'دنیا');
    expect(input.value).toBe('سلام دنیا');
  });

  it('leaves an added mark out of a field of one line and out of a sentence', () => {
    document.body.innerHTML = '<input><textarea>هوا خوب است</textarea>';
    const input = document.querySelector('input')!;
    insertText(input, 'هوای تهران.', true);
    expect(input.value).toBe('هوای تهران');
    input.value = '';
    insertText(input, 'هوا چطور است؟', true);
    expect(input.value).toBe('هوا چطور است؟');
    // The speaker's own mark stays.
    input.value = '';
    insertText(input, 'سلام.');
    expect(input.value).toBe('سلام.');

    const area = document.querySelector('textarea')!;
    area.setSelectionRange(3, 3);
    insertText(area, 'امروز.', true);
    expect(area.value).toBe('هوا امروز خوب است');
    area.setSelectionRange(area.value.length, area.value.length);
    insertText(area, 'برویم.', true);
    expect(area.value).toBe('هوا امروز خوب است برویم.');
  });

  it('writes into an editable element at the selection', () => {
    document.body.innerHTML = '<div contenteditable="true">سلام</div>';
    const div = document.querySelector('div')!;
    // jsdom has no isContentEditable: treat the element as editable here.
    Object.defineProperty(div, 'isContentEditable', { value: true });
    const range = document.createRange();
    range.setStart(div.firstChild!, 4);
    range.collapse(true);
    document.getSelection()!.removeAllRanges();
    document.getSelection()!.addRange(range);
    insertText(div, 'دنیا');
    expect(div.textContent).toBe('سلام دنیا');
  });
});

describe('insertText into paragraphs', () => {
  it('keeps an added mark at the start of a paragraph, not within a sentence', () => {
    document.body.innerHTML = '<div contenteditable="true"><p>سلام</p><p>هوا خوب است</p></div>';
    const div = document.querySelector('div')!;
    Object.defineProperty(div, 'isContentEditable', { value: true });
    const second = div.lastChild!;
    const put = (offset: number, text: string) => {
      const range = document.createRange();
      range.setStart(second.firstChild!, offset);
      document.getSelection()!.removeAllRanges();
      document.getSelection()!.addRange(range);
      insertText(div, text, true);
    };
    put(3, 'امروز.');
    expect(second.textContent).toBe('هوا امروز خوب است');
    second.textContent = 'هوا خوب است';
    put(0, 'بله.');
    expect(second.textContent).toContain('بله.');
  });
});

describe('editableTarget', () => {
  it('accepts text fields and refuses others', () => {
    document.body.innerHTML =
      '<input id="a"><input id="b" type="checkbox"><input id="c" readonly><textarea id="d"></textarea><button id="e"></button>';
    const ids = ['a', 'b', 'c', 'd', 'e'].filter((id) =>
      editableTarget(document.getElementById(id)),
    );
    expect(ids).toEqual(['a', 'd']);
  });

  it('finds the focused field inside an open shadow root', () => {
    document.body.innerHTML = '<x-field></x-field>';
    const host = document.querySelector('x-field')!;
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<input>';
    root.querySelector('input')!.focus();
    expect(focusedEditable(document)).toBe(root.querySelector('input'));
  });
});
