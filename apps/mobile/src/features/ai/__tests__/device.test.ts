import { labels, parseReport, topicOf, suggestions } from '../device';
import { nutrition } from '@aurafit/core';

test('matches classifier output index and reads common report labels', () => {
  expect(labels).toHaveLength(101);
  expect(labels[75]).toBe('pho');
  expect(parseReport('Weight (kg) 71,2\nSMM (kg) 32.5\nPBF (%) 18.3')).toEqual({
    weightKg: 71.2,
    muscleKg: 32.5,
    fatPercent: 18.3,
  });
});
test('rejects uncertain measurements, targets and pounds', () => {
  expect(parseReport('Weight (lb) 158\nWeight 55 - 90\nTarget Weight 67.3\nPBF 123\nSMM 21 22')).toEqual({
    weightKg: null,
    muscleKg: null,
    fatPercent: null,
  });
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
