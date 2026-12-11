/**
 * Ask before leaving a screen with unsaved changes ("Bỏ thay đổi?").
 *
 * - Back button, swipe back, header back, tab switch away from a pushed screen: blocked while `dirty`,
 *   then the app's own dialog (`dialog.confirm`, drawn on web) asks Keep editing / Discard.
 * - Web: closing or reloading the tab while `dirty` shows the browser's own "Leave site?" prompt.
 * - After a successful save, call `allowLeave()` right before navigating away so no prompt shows.
 */
import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { dialog } from '@/ui';

export function useUnsavedChangesGuard(dirty: boolean) {
  const { t } = useTranslation('common');
  const [released, setReleased] = useState(false);
  const disable = usePreventRemove(dirty && !released, ({ repeat }) => {
    void dialog
      .confirm({
        title: t('unsaved.title'),
        message: t('unsaved.message'),
        confirmLabel: t('unsaved.discard'),
        cancelLabel: t('unsaved.keep'),
        destructive: true,
      })
      .then((discard) => {
        if (!discard) return;
        setReleased(true);
        repeat();
      });
  });

  return {
    /** Call after saving, right before `router.back()` / `router.replace()`. */
    allowLeave: () => {
      setReleased(true);
      disable();
    },
  };
}
