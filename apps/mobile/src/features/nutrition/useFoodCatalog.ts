import { useQuery } from '@tanstack/react-query';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import { catalogSchema } from './catalog';
import snapshot from './catalog.snapshot.json';
import { loadCatalog, storeCatalog } from './catalogCache';

const bundled = catalogSchema.parse(snapshot);
export function useFoodCatalog(signedIn: boolean) {
  return useQuery({
    queryKey: ['nutrition', 'food-catalog', 3],
    enabled: signedIn && isSupabaseConfigured,
    staleTime: 1000 * 60 * 60,
    initialData: () => {
      try {
        const cached = loadCatalog();
        if (cached) return catalogSchema.parse(JSON.parse(cached));
      } catch { /* corrupt or unavailable cache */ }
      return bundled;
    },
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('food_catalog_v3');
      if (error) throw error;
      const rows = catalogSchema.parse(data);
      try { storeCatalog(JSON.stringify(rows)); } catch { /* offline fallback is bundled */ }
      return rows;
    },
  }).data;
}
