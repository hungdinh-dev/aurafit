import { decideReport, findSpots, flatten, isolateValue, readValue, thicken, type ReportKey, type Word } from '../report';

/** Names, numbers and places of an InBody 270 sheet as OCR returns them. The numbers are invented. */
const word = ([text, x0, y0, x1, y1]: [string, number, number, number, number]): Word => ({ text, x0, y0, x1, y1 });
const SHEET = (
  [
    ['Body', 434, 461, 487, 482],
    ['Fat', 495, 462, 526, 478],
    ['Mass', 533, 462, 585, 479],
    ['16.2', 706, 462, 751, 480],
    ['(7.6~15.1)', 800, 462, 900, 480],
    ['Weight', 433, 501, 506, 522],
    ['70.4', 704, 501, 751, 519],
    ['Target', 947, 502, 990, 521],
    ['Weight', 995, 501, 1044, 520],
    ['63.', 1117, 500, 1140, 518],
    ['Weight', 947, 529, 995, 547],
    ['Control', 1001, 528, 1051, 543],
    ['7.4', 1130, 528, 1160, 545],
    ['Weight', 162, 667, 229, 687],
    ['115', 604, 663, 624, 672],
    ['70.4', 583, 677, 631, 695],
    ['SMM', 163, 712, 209, 742],
    ['110', 549, 706, 567, 716],
    ['30.', 552, 728, 581, 747],
    ['Fat', 953, 951, 976, 966],
    ['Free', 981, 951, 1013, 965],
    ['Mass', 1019, 950, 1057, 965],
    ['54.', 1125, 945, 1149, 963],
    ['PBF', 172, 995, 216, 1011],
    ['20.0', 553, 981, 578, 990],
    ['23.0', 629, 1002, 677, 1020],
    ['History', 404, 1587, 498, 1605],
    ['Weight', 179, 1649, 244, 1671],
    ['65.1', 344, 1640, 392, 1658],
    ['SMM', 179, 1706, 228, 1723],
    ['27.5', 345, 1700, 392, 1718],
    ['PBF', 179, 1770, 221, 1787],
    ['24.9', 345, 1764, 392, 1782],
  ] as [string, number, number, number, number][]
).map(word);

describe('pairing names with numbers by place (HLT-16)', () => {
  const at = findSpots(SHEET).map((s) => [s.key, s.x, Math.round(s.y)]);

  it('finds the value beside or under each name, also when it is cut off', () => {
    expect(at).toEqual(
      expect.arrayContaining([
        ['fatKg', 706, 471],
        ['weightKg', 704, 510],
        ['weightKg', 583, 686],
        ['muscleKg', 552, 738],
        ['leanKg', 1125, 954],
        ['fatPct', 629, 1011],
      ]),
    );
  });

  it('leaves out ruler marks, targets, controls and the history of older reports', () => {
    expect(at).toHaveLength(6);
    expect(findSpots(SHEET.filter((w) => w.y0 > 1500))).toEqual([]);
    expect(findSpots([])).toEqual([]);
  });
});

describe('deciding what the sheet proves', () => {
  const times = (n: number, key: ReportKey, value: number) => Array.from({ length: n }, () => ({ key, value }));
  const good = [...times(3, 'weightKg', 70.4), ...times(3, 'fatKg', 16.2), ...times(3, 'leanKg', 54.2), ...times(3, 'fatPct', 23), ...times(4, 'muscleKg', 30.4)];

  it('keeps numbers that add up and drops the misreadings beside them', () => {
    const report = { weightKg: 70.4, fatKg: 16.2, leanKg: 54.2, fatPct: 23, muscleKg: 30.4 };
    expect(decideReport(good)).toEqual(report);
    expect(decideReport([...good, ...times(5, 'weightKg', 71.4), { key: 'leanKg', value: 84.2 }])).toEqual(report);
  });

  it('leaves out one number that does not fit instead of guessing', () => {
    const wrong = [...good.filter((r) => r.key !== 'leanKg'), ...times(6, 'leanKg', 51.2)];
    expect(decideReport(wrong)).toMatchObject({ weightKg: 70.4, fatPct: 23, leanKg: null });
  });

  it('gives nothing without a proof', () => {
    const empty = { weightKg: null, fatKg: null, leanKg: null, fatPct: null, muscleKg: null };
    expect(decideReport([...times(6, 'weightKg', 70.4), ...times(6, 'muscleKg', 30.4)])).toEqual(empty);
    expect(decideReport([{ key: 'weightKg', value: 70.4 }, { key: 'fatKg', value: 16.2 }, { key: 'leanKg', value: 54.2 }])).toEqual(empty);
    expect(decideReport([])).toEqual(empty);
  });

  it('keeps skeletal muscle only when the readings agree and fit the fat-free mass', () => {
    const main = good.filter((r) => r.key !== 'muscleKg');
    expect(decideReport([...main, ...times(3, 'muscleKg', 30.4), ...times(2, 'muscleKg', 35)]).muscleKg).toBeNull();
    expect(decideReport([...main, ...times(6, 'muscleKg', 50.4)]).muscleKg).toBeNull();
  });

  it('puts the decimal point back and refuses a lost digit', () => {
    expect(readValue('muscleKg', '304\n', 2)).toBe(30.4);
    expect(readValue('weightKg', '1 043', 3)).toBe(104.3);
    expect(readValue('muscleKg', '34', 2)).toBeNull();
    expect(readValue('fatPct', '904', 2)).toBeNull();
  });
});

describe('keeping only the strokes of a number', () => {
  const W = 320;
  const H = 130;
  /** Solid blocks stand for digits: the rule looks at sizes and places only. */
  const page = (blocks: [number, number, number, number][], paper: (x: number) => number = () => 220) => {
    const gray = new Uint8ClampedArray(W * H);
    for (let i = 0; i < gray.length; i++) gray[i] = paper(i % W);
    for (const [x, y, w, h] of blocks) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) gray[j * W + i] = paper(i) * 0.2;
    return flatten(gray, W, H, 48);
  };
  const DIGITS: [number, number, number, number][] = [[120, 45, 18, 40], [146, 45, 18, 40], [170, 79, 6, 6], [186, 45, 18, 40]];
  const RULER: [number, number, number, number][] = [[118, 12, 10, 22], [131, 12, 10, 22], [0, 110, 320, 3], [214, 62, 10, 23]];

  it('erases ruler marks, lines and the unit, also under a shadow', () => {
    for (const paper of [() => 220, (x: number) => 230 - x * 0.35]) {
      const value = isolateValue(page([...DIGITS, ...RULER], paper), W, H, 40, 125, 65)!;
      expect(value.whole).toBe(2);
      // 120 → 204 and 45 → 85, with a margin of 16.
      expect([value.width, value.height]).toEqual([84 + 32, 40 + 32]);
      expect(thicken(value).pixels).toHaveLength(value.pixels.length);
    }
  });

  it('finds the whole number from its last digit', () => {
    expect(isolateValue(page(DIGITS), W, H, 40, 190, 65)!.whole).toBe(2);
  });

  it('refuses strokes that do not look like one decimal', () => {
    expect(isolateValue(page(DIGITS.filter((d) => d[2] !== 6)), W, H, 40, 125, 65)).toBeNull();
    expect(isolateValue(page([]), W, H, 40, 125, 65)).toBeNull();
    // Many thin strokes side by side must end, not loop.
    expect(isolateValue(page(Array.from({ length: 30 }, (_, i) => [20 + i * 9, 45, 2, 40])), W, H, 40, 125, 65)).toBeNull();
  });
});
