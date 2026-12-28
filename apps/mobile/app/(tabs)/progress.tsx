import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { CAPTURE_BUTTON_CLEARANCE } from '@/features/capture/CaptureButton';
import { BodyProgress } from '@/features/progress/components/BodyProgress';
import { FoodProgress } from '@/features/progress/components/FoodProgress';
import { ScoreProgress } from '@/features/progress/components/ScoreProgress';
import { useCanSync } from '@/features/workout/api';
import { PreviewNote } from '@/features/workout/components/common';
import { TrainProgress } from '@/features/workout/train/components/TrainProgress';
import { FadeIn, Screen, SegmentedControl } from '@/ui';

const PARTS = { train: TrainProgress, body: BodyProgress, food: FoodProgress, score: ScoreProgress } as const;
type Part = keyof typeof PARTS;
const PART_KEYS = Object.keys(PARTS) as Part[];
const asPart = (v: unknown): Part => PART_KEYS.find((p) => p === v) ?? 'train';

/**
 * Tiến độ (PRG-11, boards TD1–TD4): everything that looks back, in four parts – Tập (recovery,
 * 30-day numbers), Cơ thể (weight, sleep, body reports), Ăn uống (calories, protein, water) and Điểm
 * (daily score). The open part lives in the URL (`?seg=score`), so links can open one directly.
 */
export default function ProgressTab() {
  const { t } = useTranslation('progress');
  const canSync = useCanSync();
  const params = useLocalSearchParams<{ seg?: string }>();
  const part = asPart(params.seg);
  const Body = PARTS[part];
  return (
    <Screen title={t('screenTitle')} bottomInset={CAPTURE_BUTTON_CLEARANCE}>
      <SegmentedControl<Part>
        accessibilityLabel={t('tab.partsA11y')}
        options={PART_KEYS.map((p) => ({ value: p, label: t(`tab.part.${p}`) }))}
        value={part}
        onChange={(seg) => router.setParams({ seg })}
      />
      {!canSync ? <PreviewNote text={t('signInNeeded')} /> : null}
      <FadeIn key={part}>
        <Body />
      </FadeIn>
    </Screen>
  );
}
