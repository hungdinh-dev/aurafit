import { useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/lib/auth';

import { notificationKeys, useNotificationPrefs, useUnreadNotificationCount } from './api';
import { timerPushOn } from './kinds';
import { setAppBadge, startPushClient, syncPush } from './push';
import { setTimerPushEnabled } from './timerPush';

/**
 * Web Push glue (NTF-03), mounted once in app/_layout.tsx. Web only – native renders nothing.
 * - keeps this device registered for whoever is signed in (push.web.ts `syncPush`);
 * - a push that arrives while the app is open refreshes the inbox; a tapped one navigates;
 * - the number on the app icon follows the unread count (cleared when everything is read);
 * - the timer pushes follow their switches in the notification settings (NTF-02).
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
  const pushMuted = useNotificationPrefs().data?.pushMutedTopics;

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

  useEffect(() => {
    if (!pushMuted) return; // not loaded yet: keep what the device remembered
    setTimerPushEnabled('rest_done', timerPushOn('rest_done', pushMuted));
    setTimerPushEnabled('focus_done', timerPushOn('focus_done', pushMuted));
    setTimerPushEnabled('workout_idle', timerPushOn('workout_idle', pushMuted));
  }, [pushMuted]);

  return null;
}
