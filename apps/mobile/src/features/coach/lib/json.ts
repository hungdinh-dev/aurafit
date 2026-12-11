import type { Json } from '@aurafit/db';

/** Converts a plain object (interfaces without index signatures) to a jsonb value. */
export function toJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value ?? null)) as Json;
}

/** `toJson` for NOT NULL jsonb columns: generated Insert/Row types exclude `null` there. */
export function toJsonValue(value: object): NonNullable<Json> {
  return JSON.parse(JSON.stringify(value)) as NonNullable<Json>;
}

/** True for a non-null, non-array object. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
