import { finishText } from './recognized';

describe('finishText', () => {
  it('adds marks before the cleanup, also around a gap', async () => {
    const punctuate = vi.fn(async (text: string) => `${text}.`);
    const normalize = (text: string) => text.replace('ي', 'ی');
    const result = await finishText('علي <unk> رفت', { punctuate, normalize });
    expect(result).toEqual({ text: 'علی … رفت.', addedEnd: true });
    expect(punctuate.mock.calls[0][0]).not.toContain('…');
  });

  it('keeps the words without marks where they are off or fail', async () => {
    vi.spyOn(console, 'warn').mockReturnValue();
    const plain = { text: 'علی رفت', addedEnd: false };
    expect(await finishText(' علی رفت ', {})).toEqual(plain);
    const punctuate = () => Promise.reject(new Error('no memory'));
    expect(await finishText('علی رفت', { punctuate })).toEqual(plain);
  });
});
