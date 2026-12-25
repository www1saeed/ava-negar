import { numbersInWords } from './number-words';

/** The text with every number found in digits. */
function converted(text: string): string {
  let out = '';
  let at = 0;
  for (const n of numbersInWords(text)) {
    out += text.slice(at, n.start) + n.digits;
    at = n.end;
  }
  return out + text.slice(at);
}

describe('numbersInWords', () => {
  it.each([
    ['در سال هزار و نهصد و چهل بود', 'در سال ۱۹۴۰ بود'],
    ['سال هزار و سیصد و پنجاه و هفت', 'سال ۱۳۵۷'],
    ['دو هزار و بیست و چهار', '۲۰۲۴'],
    ['یک هزار و صد و یک نفر', '۱۱۰۱ نفر'],
    ['بیست و یک نفر و سی و دو خانه', '۲۱ نفر و ۳۲ خانه'],
    ['دویست و پنجاه هزار تومان', '۲۵۰ هزار تومان'],
    ['پونصد و شیش', '۵۰۶'],
    ['سی\u200cو\u200cپنج سال', '۳۵ سال'],
    ['سه میلیون و پانصد هزار تومان', '۳ میلیون و ۵۰۰ هزار تومان'],
    ['دو میلیارد و سه میلیون و صد و ده', '۲ میلیارد و ۳ میلیون و ۱۱۰'],
    ['پنج درصد و بیست و پنج درصد', '۵ درصد و ۲۵ درصد'],
    ['دهم مهر و بیست و دوم بهمن', '۱۰ مهر و ۲۲ بهمن'],
    ['سی\u200cام آذر', '۳۰ آذر'],
    ['بیست و سوم مهرماه', '۲۳ مهرماه'],
    ['از بیست و یک تا سی و دو نفر', 'از ۲۱ تا ۳۲ نفر'],
    ['بیست و یک و سی و دو', '۲۱ و ۳۲'],
    ['پنج\u200cشنبه بیست و سوم مهر هزار و چهارصد و سه', 'پنج\u200cشنبه ۲۳ مهر ۱۴۰۳'],
    ['قرن بیست و یکم', 'قرن ۲۱\u200cام'],
  ])('%s', (text, expected) => expect(converted(text)).toBe(expected));

  it.each([
    'سه نفر، پنجاه خانه و هزار راه',
    'سه میلیون نفر',
    'بیستم شد',
    'یک و دو و سه',
    'سی چهل نفر',
    'دو هزار و چهل هزار و صد',
    'بیست و پنج شش نفر',
    'دو سوم مردم و سه صدم ثانیه',
    'چند صد هزار نفر',
    'هزار و سیصد و اندی سال',
    'بیست و دو و نیم متر',
    'هزار و یک شب',
    'سی و سه پل',
    'دو باره و سه تار و نه',
    'سال هزار و نهصد\nو چهل',
    'سال هزار و نهصد و\nچهل و پنج',
    'هزار و سیصد، و پنجاه و هفت',
    'سال هزار و نهصد و \uE000 بود',
    'دو هزار \uE000 نفر',
    '\uE000 و بیست و یک',
    'دو هزار و بیست\u200cوچهار',
    'سه تا چهار درصد',
    'دو و سه درصد',
    'پنجم و ششم مهر',
    'ساعت بیست و دو و سی دقیقه',
    'بیست و یک و سی و دو و سه',
    'سه هزار و خورده\u200cای',
    'هزار و یک دلیل',
    '',
  ])('leaves %j', (text) => expect(converted(text)).toBe(text));

  it('stays quick with a long text', () => {
    const text = 'بیست و یک و '.repeat(5000);
    const start = performance.now();
    numbersInWords(text);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it('reads every number it can be given', () => {
    const units = 'یک دو سه چهار پنج شش هفت هشت نه'.split(' ');
    const teens = 'ده یازده دوازده سیزده چهارده پانزده شانزده هفده هجده نوزده'.split(' ');
    const tens = 'بیست سی چهل پنجاه شصت هفتاد هشتاد نود'.split(' ');
    const hundreds = 'صد دویست سیصد چهارصد پانصد ششصد هفتصد هشتصد نهصد'.split(' ');
    const below1000 = (n: number): string[] => {
      const rest = n % 100;
      return [
        ...(n >= 100 ? [hundreds[Math.floor(n / 100) - 1]] : []),
        ...(rest >= 20 ? [tens[Math.floor(rest / 10) - 2]] : rest >= 10 ? [teens[rest - 10]] : []),
        ...(rest % 10 && (rest < 10 || rest >= 20) ? [units[(rest % 10) - 1]] : []),
      ];
    };
    const latin = (s: string) => s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
    for (let n = 1; n < 1_000_000; n += n < 3000 ? 1 : 997) {
      const thousands = Math.floor(n / 1000);
      const words = [
        ...(thousands ? [`${below1000(thousands).join(' و ')} هزار`] : []),
        ...below1000(n % 1000),
      ].join(' و ');
      expect(latin(converted(`${words} درصد`)).replace(' هزار', '000')).toBe(`${n} درصد`);
    }
  });
});
