// POST /functions/v1/export-data  (user JWT; verify_jwt = true)
// "Tải dữ liệu của tôi" (ACC-05, screen 58 – PrivacyData.dc.html). Returns one JSON document:
//   - account: id, email, sign-in providers, dates;
//   - data:    every row the caller owns (public.export_my_data – SECURITY INVOKER, RLS applies);
//   - files:   the caller's photos in meal-photos/<uid>/ and task-photos/<uid>/ with signed
//              download links valid for 7 days.
// Everything runs as the caller (user-scoped client), so the export can never include another
// user's rows or files. The app saves the JSON as a file (web download / iOS share sheet).
// Not yet: CSV files and a ZIP with the photos themselves (mockup) – the links cover photos.
import type { SupabaseClient } from '@supabase/supabase-js';
import { HttpError, json, serve } from '../_shared/http.ts';
import { requireUser } from '../_shared/supabase.ts';
import { chunks, listFolder, USER_BUCKETS } from './storage.ts';

const LINK_TTL_SECONDS = 7 * 24 * 60 * 60;
const FORMAT = 'aurafit-export';
const VERSION = 1;

type ExportedFile = {
  bucket: string;
  path: string;
  size: number | null;
  created_at: string | null;
  url: string | null;
};

serve(async (req) => {
  const { user, client } = await requireUser(req);
  // export_my_data is newer than the generated @aurafit/db types.
  const db = client as unknown as SupabaseClient;

  const { data, error } = await db.rpc('export_my_data');
  if (error) {
    console.error('export_my_data failed', error.code, error.message);
    throw new HttpError(500, 'export_failed', 'Could not collect your data, please try again');
  }

  const files: ExportedFile[] = [];
  for (const bucket of USER_BUCKETS) {
    const objects = await listFolder(db, bucket, user.id);
    for (const part of chunks(objects, 100)) {
      const { data: signed, error: signError } = await db.storage
        .from(bucket)
        .createSignedUrls(part.map((o) => o.path), LINK_TTL_SECONDS);
      if (signError) throw signError;
      const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl ?? null] as const));
      for (const o of part) files.push({ bucket, ...o, url: urls.get(o.path) ?? null });
    }
  }

  const exportedAt = new Date();
  return json({
    format: FORMAT,
    version: VERSION,
    exported_at: exportedAt.toISOString(),
    links_expire_at: new Date(exportedAt.getTime() + LINK_TTL_SECONDS * 1000).toISOString(),
    account: {
      id: user.id,
      email: user.email ?? null,
      created_at: user.created_at,
      email_confirmed_at: user.email_confirmed_at ?? null,
      last_sign_in_at: user.last_sign_in_at ?? null,
      providers: [...new Set((user.identities ?? []).map((i) => i.provider))],
    },
    data: data ?? {},
    files,
  });
});
