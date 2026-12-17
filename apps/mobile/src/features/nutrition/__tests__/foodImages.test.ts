import { nutrition } from '@aurafit/core';

import { SYSTEM_FOOD_IMAGE_IDS, systemFoodImage, systemFoodImagePath } from '../foodImages';

declare const __dirname: string;
const { existsSync } = jest.requireActual<{ existsSync(file: string): boolean }>('fs');
const { join } = jest.requireActual<{ join(...parts: string[]): string }>('path');

describe('system food pictures', () => {
  it('points library foods that have one at the web asset', () => {
    expect(systemFoodImage('pho-bo', undefined, 'web')).toBe('/food-images/pho-bo.svg');
    expect(systemFoodImage('le', undefined, 'web')).toBeNull();
    expect(systemFoodImage(null, undefined, 'web')).toBeNull();
    expect(systemFoodImage('pho-bo', undefined, 'ios')).toBeNull();
  });

  it('an admin picture wins over the drawn placeholder, on every platform', () => {
    const uploaded = { 'pho-bo': 'https://x/pho.jpg', le: 'https://x/le.jpg', 'vdd:dish:HAN-1': 'https://x/han.jpg' };
    expect(systemFoodImage('pho-bo', uploaded, 'web')).toBe('https://x/pho.jpg');
    expect(systemFoodImage('le', uploaded, 'ios')).toBe('https://x/le.jpg');
    expect(systemFoodImage('vdd:dish:HAN-1', uploaded, 'android')).toBe('https://x/han.jpg');
    expect(systemFoodImage('uc-ga', uploaded, 'web')).toBe('/food-images/uc-ga.svg');
    expect(systemFoodImage(null, uploaded, 'web')).toBeNull();
  });

  it('stores a new picture under the food id, ":" written as "_", with a fresh name', () => {
    expect(systemFoodImagePath('vdd:dish:HAN-123002', 36 ** 3)).toBe('vdd_dish_HAN-123002/1000.jpg');
    expect(systemFoodImagePath('pho-bo', 1)).toBe('pho-bo/1.jpg');
    expect(systemFoodImagePath('pho-bo', 2)).not.toBe(systemFoodImagePath('pho-bo', 1));
  });

  it('every listed picture is a real library food with a file', () => {
    const ids = new Set(nutrition.FOOD_DB.map((f) => f.id));
    for (const id of SYSTEM_FOOD_IMAGE_IDS) {
      expect(ids.has(id)).toBe(true);
      expect(existsSync(join(__dirname, '..', '..', '..', '..', 'public', 'food-images', `${id}.svg`))).toBe(true);
    }
  });
});
