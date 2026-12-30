import {
  bandPosition,
  centerPadding,
  clamp,
  decimalsOf,
  defaultMajorEvery,
  formatMinSec,
  indexToOffset,
  isMultiple,
  joinMinutes,
  joinSeconds,
  middleLap,
  nearestIndex,
  nearestLap,
  offsetToIndex,
  parseTyped,
  snapToStep,
  splitMinutes,
  splitSeconds,
  stepInList,
  stepValues,
  valueAt,
  visibleWindow,
  wheelLaps,
  wheelRowStyle,
} from '../pickerMath';

describe('pickerMath', () => {
  it('counts decimals', () => {
    expect(decimalsOf(2)).toBe(0);
    expect(decimalsOf(2.5)).toBe(1);
    expect(decimalsOf(1.25)).toBe(2);
    expect(decimalsOf(1e-7)).toBe(7);
  });

  it('clamps', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });

  it('snaps to the step grid from min and stays in bounds', () => {
    expect(snapToStep(18.9, 2, 2, 50)).toBe(18);
    expect(snapToStep(19.1, 2, 2, 50)).toBe(20);
    expect(snapToStep(0.3, 0.1, 0, 1)).toBe(0.3);
    expect(snapToStep(61.3, 1.25, 0, 500)).toBe(61.25);
    expect(snapToStep(999, 2.5, 0, 500)).toBe(500);
    expect(snapToStep(-4, 2.5, 0, 500)).toBe(0);
    // max off the grid → last on-grid value under max
    expect(snapToStep(49.9, 2, 2, 49)).toBe(48);
  });

  it('lists step values without float noise', () => {
    expect(stepValues(0, 1, 0.1)).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
    expect(stepValues(2, 10, 2)).toEqual([2, 4, 6, 8, 10]);
    expect(stepValues(0, 55, 5)).toHaveLength(12);
    expect(stepValues(5, 4, 1)).toEqual([5]);
  });

  it('maps values and indexes both ways', () => {
    const values = [4, 6, 8, 12, 16];
    expect(nearestIndex(values, 11)).toBe(3);
    expect(nearestIndex(values, 100)).toBe(4);
    expect(nearestIndex([], 3)).toBe(0);
    expect(valueAt(values, -2)).toBe(4);
    expect(valueAt(values, 9)).toBe(16);
    expect(stepInList(values, 8, 1)).toBe(12);
    expect(stepInList(values, 4, -1)).toBe(4);
  });

  it('maps scroll offsets to the centred index', () => {
    expect(offsetToIndex(0, 12, 10)).toBe(0);
    expect(offsetToIndex(17, 12, 10)).toBe(1);
    expect(offsetToIndex(19, 12, 10)).toBe(2);
    expect(offsetToIndex(9999, 12, 10)).toBe(9);
    expect(offsetToIndex(-30, 12, 10)).toBe(0);
    expect(indexToOffset(3, 40)).toBe(120);
    expect(centerPadding(360, 40)).toBe(160);
    expect(centerPadding(20, 40)).toBe(0);
  });

  it('gives the visible window around an index', () => {
    expect(visibleWindow(0, 10, 2)).toEqual({ start: 0, end: 2 });
    expect(visibleWindow(5, 10, 2)).toEqual({ start: 3, end: 7 });
    expect(visibleWindow(9, 10, 2)).toEqual({ start: 7, end: 9 });
    expect(visibleWindow(0, 0, 2)).toEqual({ start: 0, end: -1 });
  });

  it('lays a round wheel out in laps with room for a flick on both sides', () => {
    expect(wheelLaps(24)).toBe(3);
    expect(wheelLaps(12)).toBe(5);
    expect(wheelLaps(13)).toBe(5);
    expect(wheelLaps(0)).toBe(1);
    expect(middleLap(23, 24, 3)).toBe(47);
    // One row on from 23 is 00 of the next lap; at rest it is 00 of the middle lap.
    expect(48 % 24).toBe(0);
    expect(middleLap(48, 24, 3)).toBe(24);
    expect(middleLap(0, 24, 3)).toBe(24);
  });

  it('reaches a value on a round wheel the short way', () => {
    expect(nearestLap(47, 0, 24, 3)).toBe(48);
    expect(nearestLap(24, 23, 24, 3)).toBe(23);
    expect(nearestLap(42, 20, 24, 3)).toBe(44);
    expect(nearestLap(24, 0, 24, 3)).toBe(24);
    // Never past the ends of the laps.
    expect(nearestLap(71, 0, 24, 3)).toBe(48);
  });

  it('styles wheel rows by distance', () => {
    expect(wheelRowStyle(0)).toEqual({ fontSize: 24, opacity: 1, bold: true });
    expect(wheelRowStyle(-1).fontSize).toBe(20);
    expect(wheelRowStyle(2).opacity).toBe(0.28);
  });

  it('picks a major tick spacing that is a multiple of the step', () => {
    expect(defaultMajorEvery(2)).toBe(10);
    expect(defaultMajorEvery(2.5)).toBe(10);
    expect(defaultMajorEvery(5)).toBe(20);
    expect(defaultMajorEvery(1.25)).toBe(5);
    expect(defaultMajorEvery(1)).toBe(5);
    expect(isMultiple(10, 2.5)).toBe(true);
    expect(isMultiple(10, 3)).toBe(false);
  });

  it('splits and joins minutes of the day', () => {
    expect(splitMinutes(7 * 60 + 32, 5)).toEqual({ hour: 7, minute: 30 });
    expect(splitMinutes(7 * 60 + 33, 5)).toEqual({ hour: 7, minute: 35 });
    expect(splitMinutes(23 * 60 + 58, 5)).toEqual({ hour: 23, minute: 55 });
    expect(splitMinutes(-10, 5)).toEqual({ hour: 23, minute: 50 });
    expect(joinMinutes(18, 45)).toBe(1125);
  });

  it('splits and joins rest durations', () => {
    expect(splitSeconds(150, 15)).toEqual({ minutes: 2, seconds: 30 });
    expect(splitSeconds(100, 15)).toEqual({ minutes: 1, seconds: 45 });
    expect(splitSeconds(-5, 15)).toEqual({ minutes: 0, seconds: 0 });
    expect(joinSeconds(2, 30, 0, 600)).toBe(150);
    expect(joinSeconds(10, 45, 0, 600)).toBe(600);
    expect(joinSeconds(0, 0, 15, 600)).toBe(15);
    expect(formatMinSec(150)).toBe('2:30');
    expect(formatMinSec(5)).toBe('0:05');
  });

  it('parses typed numbers with comma or dot', () => {
    expect(parseTyped('62,5')).toBe(62.5);
    expect(parseTyped(' 62.5 kg')).toBe(62.5);
    expect(parseTyped('20')).toBe(20);
    expect(parseTyped('kg')).toBeNull();
  });

  it('places a value in the target band', () => {
    expect(bandPosition(7, 8, 12)).toBe('none');
    expect(bandPosition(8, 8, 12)).toBe('start');
    expect(bandPosition(10, 8, 12)).toBe('middle');
    expect(bandPosition(12, 8, 12)).toBe('end');
    expect(bandPosition(8, 8, 8)).toBe('only');
    expect(bandPosition(8)).toBe('none');
  });
});
