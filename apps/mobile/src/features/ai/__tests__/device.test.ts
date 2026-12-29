import { labels, looksLikePage, topicOf, suggestions } from '../device';
import { nutrition } from '@aurafit/core';

test('rejects mostly white report pages but keeps color photos on a white plate', () => {
  const pixels = new Uint8ClampedArray(400).fill(255);
  pixels.fill(0, 0, 40);
  expect(looksLikePage(pixels)).toBe(true);
  for (let i = 0; i < 40; i += 4) pixels.set([185, 95, 22, 255], i);
  expect(looksLikePage(pixels)).toBe(false);
});

test('matches classifier output index', () => {
  expect(labels).toHaveLength(101);
  expect(labels[75]).toBe('pho');
});
test('topic and local suggestions keep within the calorie budget', () => {
  expect(topicOf('Ăn gì cho đủ đạm?')).toBe('protein');
  expect(topicOf('Thêm chất xơ')).toBe('fiber');
  const remaining = { ...nutrition.FOOD_DB[0]!, kcal: 250 };
  const options = suggestions(remaining, 'protein');
  expect(options).toHaveLength(3);
  expect(options.every((f) => f.kcal <= 250)).toBe(true);
  expect(suggestions({ ...remaining, kcal: -20 }, 'meal')).toEqual([]);
});
