import { fillGaps } from './speech-to-text-engine';

describe('fillGaps', () => {
  it('turns <unk> into a gap set apart by spaces, one for a run of them', () => {
    expect(fillGaps('در ساعت<unk> دقیقه')).toBe('در ساعت … دقیقه');
    expect(fillGaps('تا سال <unk><unk>درصد')).toBe('تا سال … درصد');
    expect(fillGaps('<unk> سلام <unk>')).toBe('… سلام …');
  });

  it('leaves text without <unk> alone', () => {
    expect(fillGaps(' سلام  دنیا ')).toBe(' سلام  دنیا ');
  });
});
