// Storage helpers shared by export-data and delete-account (candidate for _shared/).
import type { SupabaseClient } from '@supabase/supabase-js';

/** Private buckets whose `<user_id>/…` folder belongs to one user. */
export const USER_BUCKETS = ['meal-photos', 'task-photos'] as const;
export type UserBucket = (typeof USER_BUCKETS)[number];

export type StoredFile = { path: string; size: number | null; created_at: string | null };

const PAGE = 1000;

/** Every object under `<prefix>/` (sub-folders included). Folders come back from `list` with `id: null`. */
export async function listFolder(db: SupabaseClient, bucket: string, prefix: string): Promise<StoredFile[]> {
  const files: StoredFile[] = [];
  const queue = [prefix];
  while (queue.length > 0) {
    const dir = queue.shift()!;
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await db.storage
        .from(bucket)
        .list(dir, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } });
      if (error) throw error;
      for (const item of data ?? []) {
        const path = `${dir}/${item.name}`;
        if (item.id === null) {
          queue.push(path);
        } else {
          const size = (item.metadata as { size?: unknown } | null)?.size;
          files.push({ path, size: typeof size === 'number' ? size : null, created_at: item.created_at ?? null });
        }
      }
      if ((data?.length ?? 0) < PAGE) break;
    }
  }
  return files;
}

export function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
