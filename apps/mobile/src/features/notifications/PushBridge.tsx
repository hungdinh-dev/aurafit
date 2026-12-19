import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/lib/auth';

import { notificationKeys, useUnreadNotificationCount } from './api';
import { setAppBadge, startPushClient, syncPush } from './push';

/**
 * Web Push glue (NTF-03), mounted once in app/_layout.tsx. Web only – native renders nothing.
 * - keeps this device registered for whoever is signed in (push.web.ts `syncPush`);
 * - a push that arrives while the app is open refreshes the inbox; a tapped one navigates;
 * - the number on the app icon follows the unread count (cleared when everything is read).
 */
export function PushBridge() {
  return Platform.OS === 'web' ? <WebPushBridge /> : null;
}

function WebPushBridge() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const router = useRouter();
  const queryClient = useQueryClient();
  const unread = useUnreadNotificationCount();

  useEffect(() => {
    void syncPush(userId);
  }, [userId]);

  useEffect(
    () =>
      startPushClient({
        onNavigate: (path) => router.push(path as Href),
        onPush: () => void queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
      }),
    [router, queryClient],
  );

  useEffect(() => {
    setAppBadge(userId ? unread : 0);
  }, [userId, unread]);

  return null;
}
