import { isSwipe, swipeOffset, swipeStaysOpen } from '../swipe';

describe('swipe row', () => {
  it('takes only clearly sideways drags', () => {
    expect(isSwipe(-12, 4)).toBe(true);
    expect(isSwipe(-8, 0)).toBe(false);
    expect(isSwipe(-20, 18)).toBe(false);
  });

  it('never slides past the button or to the right', () => {
    expect(swipeOffset(false, -30, 88)).toBe(-30);
    expect(swipeOffset(false, -300, 88)).toBe(-88);
    expect(swipeOffset(false, 40, 88)).toBe(0);
    expect(swipeOffset(true, 40, 88)).toBe(-48);
  });

  it('opens past half the button, or on a flick', () => {
    expect(swipeStaysOpen(false, -40, 0, 88)).toBe(false);
    expect(swipeStaysOpen(false, -50, 0, 88)).toBe(true);
    expect(swipeStaysOpen(false, -20, -0.8, 88)).toBe(true);
    expect(swipeStaysOpen(true, 20, 0.8, 88)).toBe(false);
    expect(swipeStaysOpen(true, 20, 0, 88)).toBe(true);
  });
});
