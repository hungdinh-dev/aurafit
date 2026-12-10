/** "Download my data" (ACC-05): response of the Edge Function export-data and the saved file. */
import { z } from '@/lib/zod';

export const ExportSchema = z.looseObject({
  format: z.literal('aurafit-export'),
  version: z.number(),
  exported_at: z.string(),
  links_expire_at: z.string().optional(),
  data: z.record(z.string(), z.array(z.unknown())),
  files: z.array(z.looseObject({ bucket: z.string(), path: z.string() })),
});
export type DataExport = z.infer<typeof ExportSchema>;

/** "aurafit-data-2026-12-10.json" (local date of the export). */
export function exportFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `aurafit-data-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

export type ExportSummary = { tables: number; rows: number; files: number };

/** Counts for the "saved" message: tables with at least one row, rows, photo links. */
export function summarizeExport(data: DataExport): ExportSummary {
  const lists = Object.values(data.data);
  return {
    tables: lists.filter((rows) => rows.length > 0).length,
    rows: lists.reduce((sum, rows) => sum + rows.length, 0),
    files: data.files.length,
  };
}

/** Pretty JSON for the file (2-space indent, trailing newline). */
export function exportFileContents(data: DataExport): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}
