import { workout } from '@aurafit/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCanSync } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, PushedHeader } from '@/features/workout/components/common';
import { ExerciseRow } from '@/features/workout/components/ExerciseRow';
import { MuscleThumb } from '@/features/workout/components/MuscleThumb';
import { useFavoriteExercises } from '@/features/workout/favorites';
import {
  LIBRARY_EQUIPMENT,
  LIBRARY_PAGE,
  MUSCLE_GROUPS,
  countBy,
  exercisesInGroup,
  filterExercises,
  musclesOfGroup,
  type EquipmentFilter,
  type GroupFilter,
} from '@/features/workout/library';
import { useScheduleDraft } from '@/features/workout/schedule';
import { useSwapPick } from '@/features/workout/sessionSwap';
import { useSetupStore } from '@/features/workout/setup/store';
import { draftForExercise } from '@/features/workout/sessionLogic';
import { useWorkoutStore } from '@/features/workout/store';
import { GroupedList, ListRow, SymbolIcon, Screen, Text, TextField, haptics, radii, spacing, useTheme } from '@/ui';

const GROUP_COUNTS = countBy('group');
const GROUP_MUSCLES = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, musclesOfGroup(g)])) as Record<
  workout.MuscleGroupCode,
  workout.MuscleCode[]
>;

/** First muscle group shown per session of Thiết lập lịch (WRK-40). */
const SETUP_GROUP: Readonly<Record<string, GroupFilter>> = {
  push: 'chest',
  pull: 'back',
  upper: 'chest',
  legs: 'legs',
  lower: 'legs',
  full: 'legs',
  chest: 'chest',
  back: 'back',
  shoulders: 'shoulders',
  arms: 'biceps',
  glutes: 'glutes',
  core: 'abs',
};

/**
 * Thư viện bài tập (library v2): one page – muscle group tiles with a body icon (plus Favourites and
 * All), then the equipment chips of that group, then the list. Each account keeps favourites, so a
 * workout starts from the user's own list instead of a new search (WRK-01 / WRK-09).
 */
export default function LibraryScreen() {
  const { pick, split } = useLocalSearchParams<{ pick?: string; split?: string }>();
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const names = useCatalogNames();
  const canSync = useCanSync();
  const fav = useFavoriteExercises();
  // From Thiết lập lịch the list opens on the muscles of the session being composed.
  const [groupPick, setGroupPick] = useState<GroupFilter | null>(() => (pick === 'setup' && split ? (SETUP_GROUP[split] ?? null) : null));
  const [equipment, setEquipment] = useState<EquipmentFilter>('all');
  const [query, setQuery] = useState('');
  const active = useWorkoutStore((s) => s.active);
  const [paging, setPaging] = useState({ key: '', limit: LIBRARY_PAGE });

  // Until the user picks, open on their favourites when they have some.
  const group: GroupFilter = groupPick ?? (fav.slugs.length > 0 ? 'favorites' : 'chest');
  const searching = query.trim().length > 0;

  const groupList = useMemo(() => exercisesInGroup(group, fav.slugs), [group, fav.slugs]);
  const equipmentCounts = useMemo(() => countBy('equipment', groupList), [groupList]);
  const list = useMemo(
    // Search matches the English and the local name.
    () => filterExercises({ group, equipment, query, favorites: fav.slugs }, (slug) => `${names.exerciseEn(slug)} ${names.exercise(slug)}`),
    [group, equipment, query, fav.slugs, names],
  );

  // A new filter starts from the top of its list again.
  const filterKey = `${group}|${equipment}|${query}`;
  const limit = paging.key === filterKey ? paging.limit : LIBRARY_PAGE;
  const shown = list.slice(0, limit);
  const more = list.length - shown.length;

  const groupLabel = (g: GroupFilter) =>
    g === 'favorites'
      ? t('library.favorites')
      : g === 'all'
        ? t('library.all')
        : g === 'stretch'
          ? t('library.stretch')
          : names.group(g);
  const header = [
    searching ? t('library.search') : groupLabel(group),
    equipment === 'all' ? null : names.equipment(equipment),
    t('library.count', { count: list.length }),
  ]
    .filter(Boolean)
    .join(' · ');

  const chooseGroup = (g: GroupFilter) => {
    haptics.selection();
    setQuery('');
    setGroupPick(g);
    // Keep the equipment filter only when the new group has exercises for it.
    if (equipment !== 'all' && !exercisesInGroup(g, fav.slugs).some((e) => e.equipment === equipment)) {
      setEquipment('all');
    }
  };

  const open = (slug: string) => {
    // Lịch tập (WRK-30, L4): add to the day being edited.
    if (pick === 'schedule') {
      haptics.success();
      useScheduleDraft.getState().add(slug);
      router.back();
      return;
    }
    // Đổi bài of a saved workout (WRK-39): the summary asks to confirm.
    if (pick === 'replace') {
      haptics.selection();
      useSwapPick.getState().choose(slug);
      router.back();
      return;
    }
    // Thiết lập lịch (WRK-40): add to the session being composed.
    const personal = workout.PERSONAL_SPLITS.find((s) => s === split);
    if (pick === 'setup' && personal) {
      haptics.success();
      useSetupStore.getState().addExercise(personal, slug);
      router.back();
      return;
    }
    if (pick && active) {
      haptics.success();
      const state = useWorkoutStore.getState();
      state.setExercises((l) => [...l, draftForExercise(slug, active.inventory)]);
      state.setCurrent(active.exercises.length);
      router.back();
      return;
    }
    router.push({ pathname: '/exercises/[slug]', params: { slug } });
  };

  const tiles: GroupFilter[] = ['favorites', ...MUSCLE_GROUPS, 'stretch', 'all'];
  const equipmentKeys: EquipmentFilter[] = [
    'all',
    ...LIBRARY_EQUIPMENT.filter((k) => (equipmentCounts[k] ?? 0) > 0 || k === equipment),
  ];

  return (
    <Screen title={t('library.title')}>
      <PushedHeader />
      <TextField
        value={query}
        onChangeText={setQuery}
        placeholder={t('library.search')}
        accessibilityLabel={t('library.search')}
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="search"
      />

      <View style={styles.section}>
        <Text variant="footnote" weight="600" color="secondary" style={styles.caption}>
          {t('library.byGroup')}
        </Text>
        <View style={styles.grid}>
          {tiles.map((g) => {
            const on = g === group && !searching;
            const count = g === 'favorites' ? fav.slugs.length : g === 'all' ? workout.EXERCISES.length : (GROUP_COUNTS[g] ?? 0);
            const label = groupLabel(g);
            return (
              <Pressable
                key={g}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${label}, ${t('library.count', { count })}`}
                onPress={() => chooseGroup(g)}
                style={({ pressed, hovered }) => [
                  styles.tile,
                  {
                    backgroundColor: on ? colors.tintSoft : pressed || hovered ? colors.fill : colors.surface,
                    borderColor: on ? colors.tint : colors.separator,
                    borderWidth: on ? 2 : StyleSheet.hairlineWidth,
                  },
                ]}>
                <View style={styles.tileIcon}>
                  {g === 'favorites' ? (
                    <SymbolIcon name="star.fill" size={26} color={colors.warning} />
                  ) : g === 'all' ? (
                    <SymbolIcon name="figure.strengthtraining.traditional" size={28} color={colors.tintText} />
                  ) : g === 'stretch' ? (
                    <SymbolIcon name="figure.arms.open" size={28} color={colors.tintText} />
                  ) : (
                    <MuscleThumb primary={GROUP_MUSCLES[g]} height={46} />
                  )}
                </View>
                <Text variant="footnote" weight="600" color={on ? colors.tintText : 'label'} numberOfLines={1}>
                  {label}
                </Text>
                <Text variant="caption" color="secondary" numberOfLines={1}>
                  {t('library.count', { count })}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text variant="footnote" weight="600" color="secondary" style={styles.caption}>
          {t('library.byEquipment')}
        </Text>
        <View style={styles.chips}>
          {equipmentKeys.map((k) => {
            const on = k === equipment;
            const count = k === 'all' ? groupList.length : (equipmentCounts[k] ?? 0);
            const label = k === 'all' ? t('library.allEquipment') : names.equipment(k);
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={searching ? label : `${label}, ${t('library.count', { count })}`}
                onPress={() => {
                  haptics.selection();
                  setEquipment(k);
                }}
                style={({ pressed, hovered }) => [
                  styles.chip,
                  {
                    backgroundColor: on ? colors.tint : pressed || hovered ? colors.fill : colors.surface,
                    borderColor: on ? colors.tint : colors.separator,
                  },
                ]}>
                <Text variant="subheadline" weight={on ? '600' : '400'} color={on ? 'onTint' : 'label'}>
                  {searching ? label : `${label} · ${count}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {!canSync && fav.slugs.length > 0 ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('library.favLocal')}
        </Text>
      ) : null}
      {fav.error ? (
        <Text variant="footnote" color="destructive" style={styles.caption}>
          {t('library.favError')}
        </Text>
      ) : null}

      {list.length === 0 ? (
        group === 'favorites' && !searching && fav.slugs.length === 0 ? (
          <EmptyCard symbol="star" body={t('library.favEmpty')} />
        ) : (
          <EmptyCard symbol="magnifyingglass" body={t('library.empty')} />
        )
      ) : (
        <GroupedList header={header}>
          {shown.map((e) => {
            const name = names.exerciseEn(e.slug);
            const local = names.exerciseLocal(e.slug);
            const isFav = fav.isFavorite(e.slug);
            return (
              <ExerciseRow
                key={e.slug}
                exercise={e}
                title={name}
                subtitle={[
                  local,
                  group === 'all' || group === 'favorites' || searching ? names.group(e.groupCode) : null,
                  names.equipment(e.equipment),
                  t(`level.${e.level}`),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                favorite={isFav}
                favoriteLabel={t(isFav ? 'library.removeFavorite' : 'library.addFavorite', { name })}
                onToggleFavorite={() => {
                  // Stay on the group being viewed (the default would jump to Favourites after the first star).
                  if (groupPick === null) setGroupPick(group);
                  fav.toggle(e.slug);
                }}
                onPress={() => open(e.slug)}
                pick={!!pick}
              />
            );
          })}
        </GroupedList>
      )}
      {more > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setPaging({ key: filterKey, limit: limit + LIBRARY_PAGE })}
          style={({ pressed, hovered }) => [
            styles.more,
            { backgroundColor: pressed || hovered ? colors.fill : colors.surface, borderColor: colors.separator },
          ]}>
          <Text variant="subheadline" weight="600" color={colors.tintText}>
            {t('library.more', { count: Math.min(more, LIBRARY_PAGE), total: more })}
          </Text>
        </Pressable>
      ) : null}

      {/* CC BY-SA attribution of the exercise pictures and videos (WRK-32). */}
      <GroupedList>
        <ListRow icon="info.circle" title={t('library.credits')} onPress={() => router.push('/exercises/credits')} />
      </GroupedList>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    width: '23.2%',
    minWidth: 72,
    maxWidth: 140,
    borderRadius: radii.inner,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    gap: 2,
  },
  tileIcon: { height: 48, justifyContent: 'center', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  more: {
    minHeight: 44,
    borderRadius: radii.inner,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    minHeight: 36,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
});
