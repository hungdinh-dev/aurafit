import { useState } from 'react';

import { getPermissionState } from '@/features/notifications/permission';
import { kv } from '@/lib/storage';

/** Set once the line was closed or followed. */
const SEEN_KEY = 'aurafit.notes.push-hint-seen';

/** "Bật thông báo để app nhắc đúng giờ": after a note with a reminder, on a device that may not show one. */
export function usePushHint() {
  const [isOn, setIsOn] = useState(false);
  return {
    isOn,
    offer: async () => {
      if (kv.getBoolean(SEEN_KEY)) return;
      const state = await getPermissionState();
      // `unsupported`: nothing the user could turn on.
      if (state !== 'granted' && state !== 'unsupported') setIsOn(true);
    },
    close: () => {
      kv.setBoolean(SEEN_KEY, true);
      setIsOn(false);
    },
  };
}
