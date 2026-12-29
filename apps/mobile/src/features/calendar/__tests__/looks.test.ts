import { colors, contrastRatio } from '@/ui/theme';

import { blockFrame } from '../grid';
import { BLOCK_BORDER, BLOCK_GAP, chipLook, iconOnlyPx, noteLook, sessionLook } from '../looks';
import { calendarTones } from '../tones';

const HOUR_PX = 56;
const boxOf = (minutes: number, width: number) => ({
  width,
  height: blockFrame({ startMin: 18 * 60, minutes }, 6, HOUR_PX).height - BLOCK_GAP,
});
/** Columns of 1, 3 and 7 days on phones of 320 to 430 px, whole and shared by two blocks. */
const WIDTHS = [340, 280, 140, 115, 95, 90, 76, 47, 40, 32, 20];

describe('text inside a block (NOT-03)', () => {
  it('always has room for the lines it shows', () => {
    for (const width of WIDTHS) {
      for (let minutes = 0; minutes <= 180; minutes += 1) {
        const box = boxOf(minutes, width);
        const look = sessionLook(box, false);
        const text = look.nameLines * look.name.lineHeight + (1 + look.detailLines) * look.time.lineHeight;
        expect(look.paddingTop + text).toBeLessThanOrEqual(box.height - 2 * BLOCK_BORDER);
      }
      const note = noteLook(width);
      const below = note.isTimeBelow && note.time ? note.time.lineHeight : 0;
      expect(note.nameLines * note.name.lineHeight + below).toBeLessThanOrEqual(boxOf(30, width).height);
    }
  });

  it('shows start and end where they fit', () => {
    expect(sessionLook(boxOf(60, 95), false).hasEnd).toBe(true);
    // "~" in front needs more room.
    expect(sessionLook(boxOf(60, 95), true).hasEnd).toBe(false);
    expect(sessionLook(boxOf(60, 76), false).hasEnd).toBe(false);
    expect(sessionLook(boxOf(60, 40), false).hasEnd).toBe(false);
  });

  it('ends a long name with "…" except in a narrow column', () => {
    for (const width of [280, 95, 76]) expect(sessionLook(boxOf(60, width), false).isClipped).toBe(false);
    for (const width of [47, 40, 32]) expect(sessionLook(boxOf(60, width), false).isClipped).toBe(true);
  });

  it('drops the "~" only where the dashed edge has to say it alone', () => {
    expect(sessionLook(boxOf(60, 40), true).hasTilde).toBe(true);
    expect(sessionLook(boxOf(60, 32), true).hasTilde).toBe(false);
    expect(sessionLook(boxOf(60, 95), false).hasTilde).toBe(false);
  });

  it('shows muscles and sets only in the 1-day view, from a session of one hour', () => {
    expect(sessionLook(boxOf(60, 280), false).detailLines).toBe(1);
    expect(sessionLook(boxOf(90, 280), false).detailLines).toBe(2);
    expect(sessionLook(boxOf(45, 280), false).detailLines).toBe(0);
    expect(sessionLook(boxOf(90, 95), false).detailLines).toBe(0);
  });

  it('writes a note on one line in the 1-day view', () => {
    for (const width of [240, 280, 340]) expect(noteLook(width)).toMatchObject({ nameLines: 1, isTimeBelow: false, time: expect.anything() });
  });

  it('writes the name over the time in the 3-day view, with the lines of a short session', () => {
    // 3 days on phones of 320 to 430 px, and half of the 1-day view next to a session.
    for (const width of [76, 95, 115, 140]) {
      const { name, time } = sessionLook(boxOf(30, width), false);
      expect(noteLook(width)).toMatchObject({ name, nameLines: 1, isTimeBelow: true, time });
    }
  });

  it('leaves only the name in the week view, and next to a session in the 3-day view', () => {
    for (const width of [32, 40, 47]) expect(noteLook(width)).toMatchObject({ nameLines: 2, time: null });
  });
});

describe('two blocks at the same time in the week view (NOT-03)', () => {
  it('shows an icon that fits, where no word does', () => {
    // Half and a third of a column on phones of 320 to 430 px.
    for (const width of [10, 15, 19, 23]) expect(iconOnlyPx(width)).toBeLessThanOrEqual(width);
    expect(iconOnlyPx(19)).toBe(14);
  });

  it('keeps the words in a whole column and in half of the 3-day view', () => {
    for (const width of [32, 40, 47, 95]) expect(iconOnlyPx(width)).toBeNull();
  });
});

describe('chips above the hours (NOT-03)', () => {
  it('uses the short words in the week view', () => {
    expect(chipLook(95).isShort).toBe(false);
    expect(chipLook(40).isShort).toBe(true);
    expect(chipLook(32).text.fontSize).toBeLessThan(chipLook(40).text.fontSize);
  });
});

describe('calendar colours (NOT-03)', () => {
  it.each(['light', 'dark'] as const)('reads at 4.5 : 1 or more in %s', (scheme) => {
    const theme = colors[scheme];
    for (const [name, tone] of Object.entries(calendarTones(theme, scheme === 'dark'))) {
      expect([name, contrastRatio(tone.fg, tone.bg, theme.surface) >= 4.5]).toEqual([name, true]);
    }
  });
});
