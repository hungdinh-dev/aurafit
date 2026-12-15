import {
  SPORT_CODES,
  SPORT_MUSCLES,
  isSportCode,
  loadLevel,
  bodyFocus,
  sessionMuscles,
  sportEquivalentSets,
  sportLoad,
  sportMuscles,
  suggestHandling,
} from './sports';
import { MUSCLE_CODES } from './catalog/muscles';
import type { MuscleCode } from './types';

const LOWER: MuscleCode[] = ['quads', 'hamstrings', 'glutes', 'calves', 'abs'];
const UPPER: MuscleCode[] = ['chest', 'lats', 'front_delts', 'triceps', 'biceps', 'side_delts'];

describe('sport muscle maps', () => {
  it('use only known muscles and weights 1 / 2', () => {
    for (const code of SPORT_CODES) {
      for (const [m, w] of Object.entries(SPORT_MUSCLES[code])) {
        expect(MUSCLE_CODES).toContain(m);
        expect([1, 2]).toContain(w);
      }
    }
  });

  it('football loads the legs, swimming the shoulders and lats', () => {
    expect(sportMuscles('football', true)).toEqual(['quads', 'hamstrings', 'glutes', 'calves', 'adductors']);
    expect(sportMuscles('swimming', true)).toEqual(['lats', 'front_delts']);
    expect(sportMuscles('other')).toEqual([]);
    expect(sportMuscles('chess')).toEqual([]);
    expect(isSportCode('badminton')).toBe(true);
    expect(isSportCode('mobility')).toBe(false);
  });
});

describe('sportLoad', () => {
  it('scales with intensity and duration, clamped to 15–90 min', () => {
    expect(sportLoad({ minutes: 60, intensity: 'hard' })).toBe(1);
    expect(sportLoad({ minutes: 90, intensity: 'hard' })).toBe(1.5);
    expect(sportLoad({ minutes: 180, intensity: 'hard' })).toBe(1.5);
    expect(sportLoad({ minutes: 60, intensity: 'moderate' })).toBe(0.7);
    expect(sportLoad({ minutes: 5, intensity: 'light' })).toBe(0.1);
    expect(loadLevel(0.4)).toBe('low');
    expect(loadLevel(0.7)).toBe('medium');
    expect(loadLevel(1)).toBe('high');
  });

  it('gives hard-set equivalents for the recovery model', () => {
    const sets = sportEquivalentSets({ sport: 'football', minutes: 60, intensity: 'hard' });
    expect(sets.quads).toBe(6);
    expect(sets.abs).toBe(3);
    expect(sets.chest).toBeUndefined();
    expect(sportEquivalentSets({ sport: 'other', minutes: 60, intensity: 'hard' })).toEqual({});
  });
});

describe('sessionMuscles / sessionFocus', () => {
  it('reads primary muscles from the catalogue', () => {
    expect(sessionMuscles(['barbell_back_squat', 'leg_press', 'barbell_hip_thrust', 'unknown'])).toEqual(['quads', 'glutes']);
  });

  it('classifies upper / lower / full', () => {
    expect(bodyFocus(LOWER)).toBe('lower');
    expect(bodyFocus(UPPER)).toBe('upper');
    expect(bodyFocus(['quads', 'chest', 'lats', 'hamstrings'])).toBe('full');
    expect(bodyFocus(['abs'])).toBe('full');
  });
});

describe('suggestHandling', () => {
  it('hard football on leg day → the match replaces the session', () => {
    const s = suggestHandling({ sport: 'football', minutes: 90, intensity: 'hard', sessionMuscles: LOWER });
    expect(s.recommended).toBe('replace');
    expect(s.level).toBe('high');
    expect(s.overlap).toBeCloseTo(0.8);
    expect(s.sharedMuscles).toEqual(['quads', 'hamstrings', 'glutes', 'calves']);
  });

  it('moderate hour of football on leg day → move the session one training day', () => {
    expect(suggestHandling({ sport: 'football', minutes: 60, intensity: 'moderate', sessionMuscles: LOWER }).recommended).toBe(
      'shift'
    );
  });

  it('light game on leg day → keep it, lighter', () => {
    expect(suggestHandling({ sport: 'football', minutes: 60, intensity: 'light', sessionMuscles: LOWER }).recommended).toBe(
      'lighter'
    );
  });

  it('football on upper-body day → keep the session', () => {
    const s = suggestHandling({ sport: 'football', minutes: 90, intensity: 'hard', sessionMuscles: UPPER });
    expect(s.recommended).toBe('keep');
    expect(s.overlap).toBe(0);
  });

  it('swimming on upper-body day overlaps (lats + front delts = 2 of 6 muscles)', () => {
    expect(suggestHandling({ sport: 'swimming', minutes: 60, intensity: 'hard', sessionMuscles: UPPER }).recommended).toBe(
      'replace'
    );
    expect(suggestHandling({ sport: 'badminton', minutes: 60, intensity: 'hard', sessionMuscles: UPPER }).recommended).toBe(
      'keep'
    );
    expect(
      suggestHandling({ sport: 'swimming', minutes: 60, intensity: 'hard', sessionMuscles: ['lats', 'front_delts', 'upper_back'] })
        .recommended
    ).toBe('replace');
  });

  it('unknown sport: keep after an easy game, otherwise lighter', () => {
    expect(suggestHandling({ sport: 'other', minutes: 30, intensity: 'light', sessionMuscles: LOWER }).recommended).toBe('keep');
    expect(suggestHandling({ sport: 'other', minutes: 60, intensity: 'hard', sessionMuscles: UPPER }).recommended).toBe(
      'lighter'
    );
  });

  it('no session → keep; flags a leg session the next day', () => {
    const s = suggestHandling({
      sport: 'football',
      minutes: 90,
      intensity: 'hard',
      sessionMuscles: null,
      nextDayMuscles: LOWER,
    });
    expect(s.recommended).toBe('keep');
    expect(s.nextDayConflict).toBe(true);
    expect(
      suggestHandling({ sport: 'football', minutes: 30, intensity: 'light', sessionMuscles: [], nextDayMuscles: LOWER })
        .nextDayConflict
    ).toBe(false);
  });
});
