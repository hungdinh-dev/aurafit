import { workout } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { EQUIPMENT_CODES, useCanSync, useGymProfile, useSaveGymProfile, type GymProfile } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { PreviewNote, PushedHeader } from '@/features/workout/components/common';
import { useWorkoutStore } from '@/features/workout/store';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import {
  Button,
  Card,
  Chip,
  FadeIn,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Stepper,
  Text,
  contrastRatio,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

/**
 * Plate colours (competition plate convention, GymProfile mockup). Data colours – the same in both
 * themes; a plate too close to the card colour (white 5 kg / yellow 15 kg in light mode) gets an edge.
 */
const PLATE_COLORS: Readonly<Record<string, string>> = {
  '25': '#FF453A',
  '20': '#0A84FF',
  '15': '#FFD60A',
  '10': '#30D158',
  '5': '#F2F2F7',
  '2.5': '#FF9F0A',
  '1.25': '#A1A1A8',
};
const MACHINES = ['leg_press', 'lat_pulldown', 'seated_cable_row', 'machine_chest_press', 'cable_pushdown'] as const;
const KINDS: readonly workout.EquipmentProfileKind[] = ['gym', 'home', 'bodyweight'];
/** Varied pill widths for the chip placeholders. */
const CHIP_WIDTHS = [88, 72, 104, 64, 96, 80] as const;
const PLATE_CHIP_WIDTH = 52;
/** Stepper with a value: 44 + 12 + 64 + 12 + 44. */
const STEPPER_WIDTH = 176;

/** Kho dụng cụ – GymProfile mockup: plates on/off, machine steps, plate calculator (WRK-18). */
export default function GymProfileScreen() {
  // The tab only picks which gear list is shown; the default place is set in Lịch tập › Nơi tập.
  const [kind, setKind] = useState(() => useWorkoutStore.getState().profileKind);
  const { profile, isLoading } = useGymProfile(kind);
  // Re-mount the editor when the place type or the saved profile changes.
  return <GymEditor key={`${kind}-${profile.id ?? 'local'}-${isLoading}`} profile={profile} loading={isLoading} onKind={setKind} />;
}

/** Pills where the chips go while the saved profile loads (which ones are on is not known yet). */
function ChipsSkeleton({ count, width }: { count: number; width?: number }) {
  return (
    <SkeletonGroup style={styles.chips}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} width={width ?? CHIP_WIDTHS[i % CHIP_WIDTHS.length]} height={34} radius={radii.pill} />
      ))}
    </SkeletonGroup>
  );
}

/**
 * `loading`: first fetch of the saved profiles – the chips, machine steps and calculator wait for
 * it (placeholders), the rest of the screen is already real.
 */
function GymEditor({
  profile,
  loading,
  onKind,
}: {
  profile: GymProfile;
  loading: boolean;
  /** Another tab of the place type. */
  onKind: (kind: workout.EquipmentProfileKind) => void;
}) {
  const { t } = useTranslation('workout');
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const canSync = useCanSync();
  const kind = profile.kind;
  const save = useSaveGymProfile();
  const { colors } = useTheme();
  const [draft, setDraft] = useState<GymProfile>(profile);
  const [target, setTarget] = useState(72.5);

  const plates = draft.inventory.plates_kg ?? [...workout.DEFAULT_PLATES_KG];
  const barKg = draft.inventory.bars?.find((b) => b.type === 'olympic')?.kg ?? workout.DEFAULT_OLYMPIC_BAR_KG;
  const loadout = workout.calculatePlates(target, { barKg, platesKg: plates, plateCounts: draft.inventory.plate_counts });
  const togglePlate = (kg: number) => {
    const next = plates.includes(kg) ? plates.filter((p) => p !== kg) : [...plates, kg].sort((a, b) => b - a);
    setDraft({ ...draft, inventory: { ...draft.inventory, plates_kg: next } });
  };
  const toggleEquipment = (code: workout.EquipmentCode) => {
    const has = draft.equipment.includes(code);
    setDraft({ ...draft, equipment: has ? draft.equipment.filter((c) => c !== code) : [...draft.equipment, code] });
  };
  const machineStep = (slug: string) => {
    const ex = workout.requireExercise(slug);
    return draft.inventory.machines?.[slug]?.step_kg ?? ex.loadStepKg ?? workout.DEFAULT_MACHINE_STEP_KG;
  };
  const setMachineStep = (slug: string, step: number) =>
    setDraft({
      ...draft,
      inventory: { ...draft.inventory, machines: { ...draft.inventory.machines, [slug]: { step_kg: step } } },
    });

  const onSave = () =>
    save.mutate(
      { ...draft, kind, name: draft.name || t('gym.defaultName') },
      { onSuccess: () => haptics.success(), onError: () => haptics.error() }
    );

  return (
    <Screen title={t('gym.title')}>
      <PushedHeader />
      {!canSync ? <PreviewNote text={t('gym.localOnly')} /> : null}
      <SegmentedControl
        accessibilityLabel={t('gym.kind')}
        options={KINDS.map((k) => ({ value: k, label: t(`equipmentKind.${k}`) }))}
        value={kind}
        onChange={onKind}
      />

      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" color="secondary">
          {t('gym.equipment')}
        </Text>
        {loading ? (
          <ChipsSkeleton count={EQUIPMENT_CODES.length} />
        ) : (
          <FadeIn style={styles.chips}>
            {EQUIPMENT_CODES.map((code) => (
              <Chip
                key={code}
                label={names.equipment(code)}
                selected={draft.equipment.includes(code)}
                onPress={() => toggleEquipment(code)}
              />
            ))}
          </FadeIn>
        )}
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" color="secondary">
          {t('gym.plates')}
        </Text>
        {loading ? (
          <ChipsSkeleton count={workout.DEFAULT_PLATES_KG.length} width={PLATE_CHIP_WIDTH} />
        ) : (
          <FadeIn style={styles.chips}>
            {workout.DEFAULT_PLATES_KG.map((kg) => (
              <Chip
                key={kg}
                label={fmt.num(kg)}
                selected={plates.includes(kg)}
                onPress={() => togglePlate(kg)}
              />
            ))}
          </FadeIn>
        )}
      </View>

      <GroupedList header={t('gym.machines')}>
        {MACHINES.map((slug) => (
          <ListRow
            key={slug}
            title={names.exerciseEn(slug)}
            subtitle={names.exerciseLocal(slug) ?? undefined}
            trailing={
              loading ? (
                <Skeleton width={STEPPER_WIDTH} height={MIN_TOUCH} radius={radii.pill} />
              ) : (
                <FadeIn>
                  <Stepper
                    value={machineStep(slug)}
                    onChange={(v) => setMachineStep(slug, v)}
                    min={0.5}
                    max={20}
                    step={0.5}
                    format={(v) => t('gym.machineStep', { kg: fmt.kg(v) })}
                    accessibilityLabel={names.exerciseEn(slug)}
                    decrementLabel={t('set.decLoad')}
                    incrementLabel={t('set.incLoad')}
                  />
                </FadeIn>
              )
            }
          />
        ))}
      </GroupedList>

      {loading ? (
        <SkeletonGroup>
          <Card style={{ gap: spacing.md }}>
            <View className="flex-row items-center justify-between">
              <Text variant="headline">{t('gym.calculator')}</Text>
              <SkeletonText variant="footnote" width={72} />
            </View>
            <Skeleton height={MIN_TOUCH} radius={radii.pill} />
            <Skeleton height={styles.bar.minHeight} radius={radii.tile} />
            <SkeletonText variant="subheadline" width="60%" />
            <SkeletonText variant="footnote" width="40%" />
          </Card>
        </SkeletonGroup>
      ) : (
        <FadeIn>
          <Card style={{ gap: spacing.md }}>
            <View className="flex-row items-center justify-between">
              <Text variant="headline">{t('gym.calculator')}</Text>
              <Text variant="footnote" color="secondary">
                {t('gym.bar', { kg: fmt.kg(barKg) })}
              </Text>
            </View>
            <Stepper
              value={target}
              onChange={setTarget}
              min={barKg}
              max={400}
              step={2.5}
              format={(v) => fmt.kg(v)}
              accessibilityLabel={t('gym.target')}
              decrementLabel={t('set.decLoad')}
              incrementLabel={t('set.incLoad')}
              style={{ justifyContent: 'space-between' }}
            />
            <View
              style={styles.bar}
              accessible
              accessibilityLabel={t('gym.perSide', { plates: loadout.perSide.map((p) => fmt.kg(p)).join(' + ') })}>
              <View style={[styles.sleeve, { backgroundColor: colors.separatorStrong }]} />
              {loadout.perSide.map((kg, i) => {
                const color = PLATE_COLORS[String(kg)] ?? colors.separatorStrong;
                // Graphics need 3:1 against the card (WCAG 1.4.11) – otherwise draw the plate's edge.
                const edge = contrastRatio(color, colors.surface) < 3;
                return (
                  <View
                    key={`${kg}-${i}`}
                    style={[
                      styles.plate,
                      { height: 28 + kg * 2.4, backgroundColor: color },
                      edge ? { borderWidth: 1, borderColor: colors.separatorStrong } : null,
                    ]}
                  />
                );
              })}
            </View>
            <Text variant="subheadline">
              {loadout.perSide.length
                ? t('gym.perSide', { plates: loadout.perSide.map((p) => fmt.num(p)).join(' + ') + ' kg' })
                : t('gym.barOnly')}
            </Text>
            <Text variant="footnote" color={loadout.exact ? 'tint' : 'warning'}>
              {loadout.exact ? t('gym.exact') : t('gym.nearest', { kg: fmt.kg(loadout.achievedKg) })}
            </Text>
          </Card>
        </FadeIn>
      )}

      {save.isError ? (
        <Text variant="footnote" color="destructive">
          {t('gym.saveError')}
        </Text>
      ) : null}
      {save.isSuccess ? (
        <Text variant="footnote" color="tint">
          {t('gym.saved')}
        </Text>
      ) : null}
      <Button
        title={t('gym.save')}
        symbol="tray.and.arrow.down.fill"
        loading={save.isPending}
        disabled={loading}
        onPress={onSave}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 90 },
  sleeve: { width: 40, height: 10, borderRadius: 3 },
  plate: { width: 14, borderRadius: 3 },
});
