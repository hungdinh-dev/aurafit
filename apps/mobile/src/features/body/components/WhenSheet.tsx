import { time } from '@aurafit/core';

import { BottomSheet, Button, TimeWheel, WheelPicker, spacing } from '@/ui';

import type { BodyFormat } from '../useBodyFormat';

const YEARS_BACK = 20;
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const pad = (n: number) => String(n).padStart(2, '0');

/** Day / month / year of an old sheet; stays on real days and never passes today. */
export function DateSheet({
  visible,
  value,
  today,
  onChange,
  onClose,
  fmt,
}: {
  visible: boolean;
  value: time.LocalDate;
  today: time.LocalDate;
  onChange: (date: time.LocalDate) => void;
  onClose: () => void;
  fmt: BodyFormat;
}) {
  const { t } = fmt;
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const [thisYear] = today.split('-').map(Number) as [number];
  const daysIn = (year: number, month: number) => new Date(year, month, 0).getDate();
  const set = (year: number, month: number, day: number) => {
    const next = `${year}-${pad(month)}-${pad(Math.min(day, daysIn(year, month)))}`;
    onChange(next > today ? today : next);
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('form.date')} scroll={false}>
      <WheelPicker
        columns={[
          { values: range(1, daysIn(y, m)), value: d, onChange: (v) => set(y, m, v), accessibilityLabel: t('form.day') },
          {
            values: range(1, 12),
            value: m,
            onChange: (v) => set(y, v, d),
            format: (v) => t('form.monthShort', { n: v }),
            accessibilityLabel: t('form.month'),
            width: 96,
          },
          { values: range(thisYear - YEARS_BACK, thisYear), value: y, onChange: (v) => set(v, m, d), accessibilityLabel: t('form.year'), width: 88 },
        ]}
      />
      <Button title={t('form.done')} onPress={onClose} style={{ marginTop: spacing.lg }} />
    </BottomSheet>
  );
}

export function TimeSheet({
  visible,
  value,
  onChange,
  onClose,
  fmt,
}: {
  visible: boolean;
  value: number;
  onChange: (minutes: number) => void;
  onClose: () => void;
  fmt: BodyFormat;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={fmt.t('form.time')} scroll={false}>
      <TimeWheel value={value} step={1} onChange={onChange} accessibilityLabel={fmt.t('form.time')} />
      <Button title={fmt.t('form.done')} onPress={onClose} style={{ marginTop: spacing.lg }} />
    </BottomSheet>
  );
}
