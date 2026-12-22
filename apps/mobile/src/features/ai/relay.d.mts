import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@aurafit/db';
export function askRemote(client: SupabaseClient<Database>, pin: string, input: unknown, signal: AbortSignal): Promise<Response>;
