import type { workout } from '@aurafit/core';

import { GroupedList, ListRow } from '@/ui';

import type { DayLabels } from '../useDayLabels';

/** "Thể thao cố định" list on the Train tab (68): one row per weekly sport + "Thêm môn cố định". */
export function RecurringSportsList({
  items,
  labels,
  onOpen,
  onAdd,
}: {
  items: readonly workout.RecurringActivity[];
  labels: DayLabels;
  onOpen: (id: string) => void;
  onAdd: () => void;
}) {
  const { t, f, sportName, intensity, weekdayEvery } = labels;
  return (
    <GroupedList header={t('calendar.fixed.title')} footer={items.length === 0 ? t('calendar.fixed.empty') : undefined}>
      {items.map((r) => (
        <ListRow
          key={r.id}
          icon="flame.fill"
          title={sportName(r.sport)}
          subtitle={t('calendar.fixed.row', {
            weekday: weekdayEvery(r.weekday),
            minutes: f.num(r.minutes),
            intensity: intensity(r.intensity),
          })}
          onPress={() => onOpen(r.id)}
        />
      ))}
      <ListRow icon="plus" title={t('calendar.fixed.add')} iconTone="tint" onPress={onAdd} />
    </GroupedList>
  );
}
