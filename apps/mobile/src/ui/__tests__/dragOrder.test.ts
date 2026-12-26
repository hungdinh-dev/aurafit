import { dropIndex } from '../dragOrder';

const stack = (...heights: number[]) => {
  let y = 0;
  return heights.map((h) => {
    const row = { y, h };
    y += h + 10;
    return row;
  });
};

describe('dropIndex', () => {
  it('equal rows: a row is passed at its middle', () => {
    const rows = stack(80, 80, 80);
    expect(dropIndex(rows, 0, 49)).toBe(0);
    expect(dropIndex(rows, 0, 51)).toBe(1);
    expect(dropIndex(rows, 2, -90)).toBe(1);
    expect(dropIndex(rows, 1, -90)).toBe(0);
    expect(dropIndex(rows, 2, -400)).toBe(0);
  });

  it('a tall open card is passed after half the height of the dragged row', () => {
    const rows = stack(700, 80, 80);
    expect(dropIndex(rows, 1, -49)).toBe(1);
    expect(dropIndex(rows, 1, -51)).toBe(0);
  });

  it('the tall card itself passes a small row at its middle', () => {
    const rows = stack(700, 80, 80);
    expect(dropIndex(rows, 0, 51)).toBe(1);
    expect(dropIndex(rows, 0, 141)).toBe(2);
  });

  it('stays in place without a layout', () => {
    expect(dropIndex([undefined, { y: 0, h: 10 }], 0, 500)).toBe(0);
  });
});
