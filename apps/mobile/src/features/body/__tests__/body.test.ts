import type { Tables } from '@aurafit/db';

import { emptyForm, formOf, knownPlaces, parseNumber, placesOf, readForm, rowOf, scanFromRow, type BodyScan } from '../model';
import { bodyChart, bodyView, compareScans, signalsOf, waistNear, type BodyContext } from '../view';

const ZONE = 'Asia/Ho_Chi_Minh';
const NONE: BodyContext = { weighIns: [], waist: [], sets: [] };

// Invented numbers.
function scan(id: string, date: string, fatKg: number | null, muscleKg: number | null, over: Partial<BodyScan> = {}): BodyScan {
  return {
    id,
    measuredAt: `${date}T00:10:00.000Z`,
    date,
    brand: 'InBody',
    model: '270',
    place: null,
    heightCm: null,
    main: { weightKg: 75, fatKg, fatPct: null, leanKg: null, muscleKg },
    more: { waterKg: null, softLeanKg: null, visceralLevel: null, bmrKcal: null, waistHipRatio: null, proteinKg: null, mineralKg: null, score: null },
    segments: {},
    calculated: [],
    conditions: { meal: null, training: null, creatine: null },
    ...over,
  };
}
const MANY = [scan('a', '2026-10-04', 19.6, 32.3), scan('b', '2026-11-28', 17, 32.6), scan('c', '2026-12-19', 15.3, 32.1)];

describe('entry form (HLT-15)', () => {
  const base = emptyForm('2026-12-19', 7 * 60 + 10);

  it('reads both decimal marks and refuses anything else', () => {
    expect(parseNumber('73,1')).toBe(73.1);
    expect(parseNumber(' 73.1 ')).toBe(73.1);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('7a')).toBeNaN();
    expect(parseNumber('1.618,5')).toBeNaN();
  });

  it('saves and reopens a sheet without changing it', () => {
    const form = {
      ...base,
      place: 'Phòng chính',
      height: '169',
      main: { weightKg: '73,1', fatKg: '15,3', fatPct: '', leanKg: '', muscleKg: '32,1' },
      more: { ...base.more, visceralLevel: '7' },
      segments: { ...base.segments, trunk: { muscleKg: '25,4', fatKg: '' } },
      conditions: { meal: 'over_4h' as const, training: null, creatine: true },
    };
    const reading = readForm(form);
    expect(reading.main).toEqual({ weightKg: 73.1, fatKg: 15.3, fatPct: 20.9, leanKg: 57.8, muscleKg: 32.1 });
    const row = rowOf(form, reading, ZONE);
    expect(row).toMatchObject({
      measured_at: '2026-12-19T00:10:00.000Z',
      local_date: '2026-12-19',
      device_brand: 'InBody',
      device_model: '270',
      place: 'Phòng chính',
      height_cm: 169,
      body_fat_pct: 20.9,
      visceral_fat_level: 7,
      segments: { trunk: { muscle_kg: 25.4, fat_kg: null } },
      extras: { calculated: ['body_fat_pct', 'fat_free_mass_kg'] },
      conditions: { meal: 'over_4h', creatine: true },
    });
    const saved = scanFromRow({ id: 'x', user_id: 'u', note: null, created_at: '', updated_at: '', ...row } as Tables<'body_scans'>);
    // The numbers the app worked out are empty again, so they follow a corrected weight.
    expect(formOf(saved, ZONE, ',')).toEqual(form);
  });

  it('tells "not taking creatine" from "never answered"', () => {
    const saved = (creatine: boolean | null) => {
      const form = { ...base, main: { ...base.main, weightKg: '73' }, conditions: { ...base.conditions, creatine } };
      return rowOf(form, readForm(form), ZONE);
    };
    const back = (conditions: unknown) =>
      scanFromRow({ id: 'x', user_id: 'u', note: null, created_at: '', updated_at: '', ...saved(null), conditions } as Tables<'body_scans'>).conditions.creatine;
    expect(base.conditions.creatine).toBeNull();
    for (const answer of [true, false, null]) expect(back(saved(answer).conditions)).toBe(answer);
    // The old switch wrote this without being touched.
    expect(back({ creatine: false })).toBeNull();
  });

  it('blocks a height that cannot be right and leaves an empty one to the profile', () => {
    expect([...readForm({ ...base, height: '1,69' }).invalid]).toEqual(['height']);
    expect(readForm(base).heightCm).toBeNull();
  });

  it('suggests each place once, newest first', () => {
    const at = (place: string | null) => ({ place });
    expect(knownPlaces([at('Phòng khác'), at(null), at('Phòng chính'), at('phòng  chính')], '')).toEqual(['phòng  chính', 'Phòng khác']);
    expect(knownPlaces([at('Phòng khác'), at('Phòng chính')], ' PHÒNG CHÍNH ')).toEqual(['Phòng khác']);
  });

  it('blocks a number out of range and does not build others on it', () => {
    const reading = readForm({ ...base, main: { weightKg: '731', fatKg: '15,3', fatPct: '', leanKg: '', muscleKg: '' } });
    expect([...reading.invalid]).toEqual(['weightKg']);
    expect(reading.calculated).toEqual([]);
  });

  it('keeps another brand', () => {
    expect(emptyForm('2026-12-19', 0, { brand: 'Tanita', model: 'MC-780' })).toMatchObject({ device: 'other', brand: 'Tanita', model: 'MC-780' });
    expect(emptyForm('2026-12-19', 0, { brand: 'VISBODY', model: 'S30' })).toMatchObject({ device: 'visbody', brand: '' });
  });
});

describe('reading the reports (PRG-09)', () => {
  it('compares with the first or the previous report', () => {
    expect(bodyView(MANY, null, 'first', NONE)!.comparison!.state).toBe('fat_down_muscle_kept');
    expect(bodyView(MANY, null, 'last', NONE)!.comparison!.state).toBe('unclear');
    expect(bodyView([], null, 'first', NONE)).toBeNull();
    expect(bodyView([MANY[0]!], null, 'first', NONE)!.comparison).toBeNull();
  });

  it('warns about two places without changing the numbers or the conclusion', () => {
    const at = (s: BodyScan, place: string | null) => ({ ...s, place });
    const [a, , c] = MANY as [BodyScan, BodyScan, BodyScan];
    const plain = compareScans(a, c, NONE);
    const two = compareScans(at(a, 'Phòng khác'), at(c, 'Phòng chính'), NONE);
    expect(plain.places).toBe('unknown');
    expect(two.places).toBe('different');
    expect([two.state, two.confidence, two.changes, two.sameDevice]).toEqual([plain.state, plain.confidence, plain.changes, true]);
    expect(placesOf({ place: 'Phòng chính' }, { place: ' phòng  CHÍNH' })).toBe('same');
    expect(placesOf({ place: 'Phòng chính' }, { place: null })).toBe('unknown');
  });

  it('does not call an unanswered condition a difference', () => {
    const [a, , c] = MANY as [BodyScan, BodyScan, BodyScan];
    const with_ = (s: BodyScan, creatine: boolean | null) => ({ ...s, conditions: { ...s.conditions, creatine } });
    expect(compareScans(with_(a, null), with_(c, true), NONE).conditionsDiffer).toBe(false);
    expect(compareScans(with_(a, false), with_(c, true), NONE).conditionsDiffer).toBe(true);
  });

  it('draws no conclusion from half a reading', () => {
    const c = compareScans(scan('a', '2026-10-04', 19.6, null), MANY[2]!, NONE);
    expect(c.state).toBeNull();
    expect(c.confidence).toBe('none');
  });

  it('is only likely with a second signal', () => {
    const waist = [{ date: '2026-10-05', cm: 88 }, { date: '2026-12-18', cm: 84 }];
    const c = compareScans(MANY[0]!, MANY[2]!, { ...NONE, waist });
    expect(c.confidence).toBe('likely');
    expect(signalsOf(c).filter((s) => s.agrees).map((s) => s.key)).toEqual(['fat', 'waist']);
    expect(compareScans(MANY[0]!, MANY[2]!, NONE).confidence).toBe('early');
  });

  it('uses the weight only with weigh-ins around both reports', () => {
    const near = [{ date: '2026-10-03', weightKg: 77.2 }, { date: '2026-10-06', weightKg: 76.8 }, { date: '2026-12-15', weightKg: 73.4 }, { date: '2026-12-18', weightKg: 73 }];
    expect(compareScans(MANY[0]!, MANY[2]!, { ...NONE, weighIns: near }).signals.weight).toBe(-1);
    expect(compareScans(MANY[0]!, MANY[2]!, { ...NONE, weighIns: near.slice(1) }).signals.weight).toBeNull();
    expect(waistNear([{ date: '2026-09-01', cm: 90 }], '2026-10-04')).toBeNull();
  });

  it('starts a new series on another device', () => {
    const view = bodyView([...MANY, scan('v', '2026-12-21', 13.1, 34.6, { brand: 'VISBODY', model: 'S30' })], null, 'first', NONE)!;
    expect(view.devices.map((d) => d.label)).toEqual(['VISBODY S30', 'InBody 270']);
    expect(view.comparison).toBeNull();
    expect(view.sinceFirst!.sameDevice).toBe(false);
  });

  it('draws both numbers on one kilogram scale', () => {
    const { panels } = bodyChart({ scans: MANY, device: 'inbody|270', baseId: 'a', width: 320 });
    const perKg = panels.map((p) => Math.abs((p.points[0]!.y - p.points[1]!.y) / (p.points[0]!.value - p.points[1]!.value)));
    expect(perKg[0]).toBeCloseTo(perKg[1]!);
    for (const p of panels) for (const d of p.points) expect(d.y).toBeGreaterThanOrEqual(0);
  });
});
