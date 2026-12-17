import {
  MAX_MEAL_PHOTOS,
  addMealPhotoPatch,
  canAddMealPhoto,
  coverMealPhotoPatch,
  mealPhotoPaths,
  mealThumbPathOf,
  newMealPhotoPaths,
  removeMealPhotoPatch,
} from '../mealPhotos';

const none = { photo_path: null, extra_photo_paths: [] as string[] };
const one = { photo_path: 'u/a.jpg', extra_photo_paths: [] as string[] };
const full = { photo_path: 'u/a.jpg', extra_photo_paths: ['u/b.jpg', 'u/c.jpg'] };

describe('meal photos (NUT-24)', () => {
  it('lists the cover first, then the extra photos', () => {
    expect(mealPhotoPaths(none)).toEqual([]);
    expect(mealPhotoPaths(full)).toEqual(['u/a.jpg', 'u/b.jpg', 'u/c.jpg']);
    expect(MAX_MEAL_PHOTOS).toBe(3);
  });

  it('adds up to three photos; the first one becomes the cover', () => {
    expect(addMealPhotoPatch(none, 'u/a.jpg')).toEqual({ photo_path: 'u/a.jpg', extra_photo_paths: [] });
    expect(addMealPhotoPatch(one, 'u/b.jpg')).toEqual({ photo_path: 'u/a.jpg', extra_photo_paths: ['u/b.jpg'] });
    expect(canAddMealPhoto(full)).toBe(false);
    expect(addMealPhotoPatch(full, 'u/d.jpg')).toBeNull();
    expect(addMealPhotoPatch(one, 'u/a.jpg')).toBeNull();
  });

  it('removing the cover promotes the next photo; the last one leaves no cover', () => {
    expect(removeMealPhotoPatch(full, 'u/a.jpg')).toEqual({ photo_path: 'u/b.jpg', extra_photo_paths: ['u/c.jpg'] });
    expect(removeMealPhotoPatch(full, 'u/b.jpg')).toEqual({ photo_path: 'u/a.jpg', extra_photo_paths: ['u/c.jpg'] });
    expect(removeMealPhotoPatch(one, 'u/a.jpg')).toEqual({ photo_path: null, extra_photo_paths: [] });
    expect(removeMealPhotoPatch(one, 'u/x.jpg')).toBeNull();
  });

  it('makes any photo the cover, keeping the others in order', () => {
    expect(coverMealPhotoPatch(full, 'u/c.jpg')).toEqual({ photo_path: 'u/c.jpg', extra_photo_paths: ['u/a.jpg', 'u/b.jpg'] });
    expect(coverMealPhotoPatch(full, 'u/a.jpg')).toBeNull();
    expect(coverMealPhotoPatch(full, 'u/x.jpg')).toBeNull();
  });

  it('puts new photos in the owner folder with a thumbnail next to them', () => {
    expect(newMealPhotoPaths('uid', 5, 'abc')).toEqual({ path: 'uid/5-abc.jpg', thumb: 'uid/5-abc.thumb.jpg' });
    expect(mealThumbPathOf('uid/x.JPEG')).toBe('uid/x.thumb.jpg');
    expect(mealThumbPathOf('uid/x.png')).toBe('uid/x.png.thumb.jpg');
  });
});
