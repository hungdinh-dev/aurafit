import { health } from '@aurafit/core';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { remindersAvailable, scheduleSupplementReminders } from './reminders';
import { doseText } from './supplementFormat';
import type { SupplementRow } from './tracking';

/** Keeps the native dose reminders in step with the supplements list (no-op on web). */
export function useSupplementReminders(rows: readonly SupplementRow[] | undefined) {
  const { t } = useTranslation('health');
  const signature = rows
    ? JSON.stringify(rows.map((r) => [r.id, r.name, r.remind, r.doses, r.weekdays, r.dose_amount, r.dose_unit, r.archived_at]))
    : null;
  useEffect(() => {
    if (!remindersAvailable || !rows || signature == null) return;
    void scheduleSupplementReminders(rows, (row, anchor: health.DoseAnchor) => ({
      title: t('supp.reminderTitle', { name: row.name }),
      body: t('supp.reminderBody', { dose: doseText(t, row.dose_amount, row.dose_unit), anchor: t(`supp.anchor.${anchor}`) }),
    })).catch(() => {});
    // Re-plan only when what the reminders say or when they fire changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
}
