import { nutrition } from '@aurafit/core';

import catalog from '../catalog.snapshot.json';
import { foodPhotoKey, systemFoodImage, systemFoodImagePath } from '../foodImages';
import { FOOD_PHOTO_FOODS } from '../foodPhotoData';

declare const __dirname: string;
const { readdirSync, readFileSync } = jest.requireActual<{
  readdirSync(dir: string): string[];
  readFileSync(file: string, encoding: 'utf8'): string;
}>('fs');
const { join } = jest.requireActual<{ join(...parts: string[]): string }>('path');

const MOBILE = join(__dirname, '..', '..', '..', '..');

describe('system food pictures', () => {
  it('points library foods that have a photo at the web asset, other foods at nothing', () => {
    expect(systemFoodImage('pho-bo', undefined, 'web')).toBe('/food-images/photos/pho-bo.webp?v=2');
    expect(systemFoodImage('no-such-food', undefined, 'web')).toBeNull();
    expect(systemFoodImage(null, undefined, 'web')).toBeNull();
    expect(systemFoodImage('pho-bo', undefined, 'ios')).toBeNull();
  });

  it('an admin picture wins over the shipped photo, on every platform', () => {
    const uploaded = { 'pho-bo': 'https://x/pho.jpg', le: 'https://x/le.jpg', 'vdd:dish:HAN-1': 'https://x/han.jpg' };
    expect(systemFoodImage('pho-bo', uploaded, 'web')).toBe('https://x/pho.jpg');
    expect(systemFoodImage('le', uploaded, 'ios')).toBe('https://x/le.jpg');
    expect(systemFoodImage('vdd:dish:HAN-1', uploaded, 'android')).toBe('https://x/han.jpg');
    expect(systemFoodImage('uc-ga', uploaded, 'web')).toBe('/food-images/photos/uc-ga.webp?v=2');
    expect(systemFoodImage(null, uploaded, 'web')).toBeNull();
  });

  it('stores a new picture under the food id, ":" written as "_", with a fresh name', () => {
    expect(systemFoodImagePath('vdd:dish:HAN-123002', 36 ** 3)).toBe('vdd_dish_HAN-123002/1000.jpg');
    expect(systemFoodImagePath('pho-bo', 1)).toBe('pho-bo/1.jpg');
    expect(systemFoodImagePath('pho-bo', 2)).not.toBe(systemFoodImagePath('pho-bo', 1));
  });

  it('shows one photo for every variant of a dish', () => {
    const dishes = catalog.filter((f) => /^phở bò tái/i.test(f.name));
    expect(dishes.length).toBeGreaterThan(1);
    for (const f of dishes) expect(foodPhotoKey(f.id)).toBe('pho-bo');
  });

  it('every picture has a file and a source we may use, every food is in the library and listed once', () => {
    const library = new Set([...nutrition.FOOD_DB, ...catalog].map((f) => f.id));
    const files = readdirSync(join(MOBILE, 'public', 'food-images', 'photos')).map((f) => f.replace(/\.webp$/, ''));
    const sources = JSON.parse(readFileSync(join(MOBILE, 'scripts', 'food-photos.json'), 'utf8')) as Record<
      string,
      { license?: string; url?: string; ai?: { model: string; prompt: string; seed: number }; foods: string[] }
    >;
    const keys = Object.keys(FOOD_PHOTO_FOODS).sort();
    expect(files.sort()).toEqual(keys);
    expect(Object.keys(sources).sort()).toEqual(keys);
    const foods = keys.flatMap((k) => sources[k]!.foods);
    expect(new Set(foods).size).toBe(foods.length);
    expect(foods.filter((id) => !library.has(id))).toEqual([]);
    for (const key of keys) {
      const { ai, license, url } = sources[key]!;
      if (ai) {
        expect(ai).toEqual({ model: 'Z-Image-Turbo', prompt: expect.any(String), seed: expect.any(Number) });
        expect([license, url]).toEqual([undefined, undefined]);
      } else {
        expect(license).toMatch(/^(CC0|Public domain)/);
        expect(url).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      }
      for (const id of sources[key]!.foods) expect(foodPhotoKey(id)).toBe(key);
    }
  });
});
