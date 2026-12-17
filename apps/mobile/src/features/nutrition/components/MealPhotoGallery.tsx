import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Chip, Skeleton, SymbolIcon, Text, dialog, haptics, motion, radii, spacing, useReducedMotion, useTheme } from '@/ui';

import { useAddMealPhoto, useMealPhotoUrl, useRemoveMealPhoto, useSetMealCover, type MealWithItems } from '../api';
import { compressMealPhoto, pickMealPhoto } from '../draft';
import { MAX_MEAL_PHOTOS, MEAL_THUMB_EDGE, canAddMealPhoto, mealPhotoPaths, mealThumbPathOf } from '../mealPhotos';

const PHOTO_H = 200;
const TILE_H = 88;

type Props = {
  meal: MealWithItems;
  /** Dish names, for the photo's description. */
  names: string;
  /** Items the AI found in the cover photo (0 = not an AI meal). */
  aiCount: number;
  onMessage: (text: string) => void;
};

/**
 * Photos of a meal (NUT-24, canvas 61c): the photo being viewed on top, then a strip of up to 3
 * thumbnails and "Thêm ảnh" while there is room. Tapping a thumbnail offers view / make cover /
 * remove. New photos are compressed on the device (≤ 1024 px JPEG + 320 px thumbnail).
 */
export function MealPhotoGallery({ meal, names, aiCount, onMessage }: Props) {
  const { t } = useTranslation(['nutrition', 'common']);
  const { colors } = useTheme();
  const add = useAddMealPhoto();
  const remove = useRemoveMealPhoto();
  const cover = useSetMealCover();
  const paths = mealPhotoPaths(meal);
  const [viewing, setViewing] = useState<string | null>(null);
  const shown = viewing && paths.includes(viewing) ? viewing : (paths[0] ?? null);
  const room = canAddMealPhoto(meal);
  const busy = add.isPending || remove.isPending || cover.isPending;

  const addPhoto = async () => {
    const from = await dialog.choose<'camera' | 'library'>({
      title: t('nutrition:detail.photos.addTitle'),
      message: t('nutrition:detail.photos.addMessage', { left: MAX_MEAL_PHOTOS - paths.length }),
      options: [
        { label: t('nutrition:foodDetail.takePhoto'), value: 'camera' },
        { label: t('nutrition:foodDetail.pickPhoto'), value: 'library' },
      ],
      cancelLabel: t('common:actions.cancel'),
    });
    if (!from) return;
    const picked = await pickMealPhoto(from);
    if (!picked) return;
    if ('error' in picked) return onMessage(t('nutrition:foodDetail.photoPermission'));
    try {
      const photoUri = await compressMealPhoto(picked.uri);
      const thumbUri = await compressMealPhoto(picked.uri, MEAL_THUMB_EDGE).catch(() => null);
      const path = await add.mutateAsync({ meal, photoUri, thumbUri });
      setViewing(path);
      haptics.success();
      onMessage(t('nutrition:detail.photos.added'));
    } catch {
      haptics.error();
      onMessage(t('nutrition:detail.photos.error'));
    }
  };

  const openTile = async (path: string, index: number) => {
    const isCover = index === 0;
    const choice = await dialog.choose<'view' | 'cover' | 'remove'>({
      title: t('nutrition:detail.photos.tileTitle', { n: index + 1, total: paths.length }),
      options: [
        ...(path !== shown ? [{ label: t('nutrition:detail.photos.view'), value: 'view' as const }] : []),
        ...(!isCover ? [{ label: t('nutrition:detail.photos.makeCover'), value: 'cover' as const }] : []),
        { label: t('nutrition:detail.photos.remove'), value: 'remove' as const, destructive: true },
      ],
      cancelLabel: t('common:actions.cancel'),
    });
    if (choice === 'view') return setViewing(path);
    if (choice === 'cover') {
      cover.mutate(
        { meal, path },
        {
          onSuccess: () => {
            haptics.light();
            onMessage(t('nutrition:detail.photos.coverSet'));
          },
          onError: () => onMessage(t('nutrition:detail.photos.error')),
        },
      );
      return;
    }
    if (choice !== 'remove') return;
    const ok = await dialog.confirm({
      title: t('nutrition:detail.photos.removeTitle'),
      message: isCover && paths.length > 1 ? t('nutrition:detail.photos.removeCoverBody') : t('nutrition:detail.photos.removeBody'),
      confirmLabel: t('nutrition:detail.photos.remove'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(
      { meal, path },
      {
        onSuccess: () => onMessage(t('nutrition:detail.photos.removed')),
        onError: () => onMessage(t('nutrition:detail.photos.error')),
      },
    );
  };

  return (
    <View style={styles.wrap}>
      {shown ? (
        <HeroPhoto
          key={shown}
          path={shown}
          label={t('nutrition:detail.photoA11y', { items: names })}
          aiCount={shown === paths[0] ? aiCount : 0}
        />
      ) : null}
      <View style={styles.strip} accessibilityLabel={t('nutrition:detail.photos.stripA11y', { count: paths.length, max: MAX_MEAL_PHOTOS })}>
        {paths.map((p, i) => (
          <PhotoTile
            key={p}
            path={p}
            selected={p === shown}
            cover={i === 0}
            label={t('nutrition:detail.photos.tileA11y', { n: i + 1, total: paths.length })}
            disabled={busy}
            onPress={() => void openTile(p, i)}
          />
        ))}
        {room ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('nutrition:detail.photos.addA11y', { left: MAX_MEAL_PHOTOS - paths.length })}
            accessibilityState={{ disabled: busy, busy: add.isPending }}
            disabled={busy}
            onPress={() => void addPhoto()}
            style={({ pressed }) => [
              styles.tile,
              styles.addTile,
              paths.length === 0 && styles.addWide,
              { borderColor: colors.separator, opacity: pressed ? 0.6 : 1 },
            ]}>
            {add.isPending ? (
              <ActivityIndicator color={colors.secondaryLabel} />
            ) : (
              <>
                <SymbolIcon name="camera" size={20} color="secondary" />
                <Text variant="footnote" color="secondary" align="center">
                  {paths.length === 0
                    ? t('nutrition:detail.photos.addFirst')
                    : t('nutrition:detail.photos.addMore', { left: MAX_MEAL_PHOTOS - paths.length })}
                </Text>
              </>
            )}
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function HeroPhoto({ path, label, aiCount }: { path: string; label: string; aiCount: number }) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const url = useMealPhotoUrl(path);
  // First the signed URL, then the picture itself: pulse until the image is on screen.
  const [loaded, setLoaded] = useState(false);
  const waiting = url.isLoading || (!!url.data && !loaded);
  return (
    <View
      style={[styles.photo, { backgroundColor: colors.surfaceNested }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}>
      {waiting ? <Skeleton height={PHOTO_H} radius={0} style={StyleSheet.absoluteFill} /> : null}
      {url.data ? (
        <Image
          source={{ uri: url.data }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessible={false}
          transition={reduced ? 0 : motion.duration}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
        />
      ) : url.isLoading ? null : (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <SymbolIcon name="fork.knife" size={28} color="tertiary" />
        </View>
      )}
      {aiCount > 0 ? (
        <View style={styles.chip}>
          <Chip label={t('detail.aiItems', { count: aiCount })} symbol="sparkles" selected />
        </View>
      ) : null}
    </View>
  );
}

function PhotoTile({
  path,
  selected,
  cover,
  label,
  disabled,
  onPress,
}: {
  path: string;
  selected: boolean;
  cover: boolean;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  // The thumbnail first; photos from before NUT-24 have none, so fall back to the photo.
  const thumb = useMealPhotoUrl(mealThumbPathOf(path));
  const full = useMealPhotoUrl(thumb.isError ? path : null);
  const uri = thumb.data ?? full.data ?? null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: colors.surfaceNested, borderColor: selected ? colors.tint : 'transparent', opacity: pressed ? 0.7 : 1 },
      ]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      ) : (
        <Skeleton height={TILE_H} radius={0} style={StyleSheet.absoluteFill} />
      )}
      {cover ? (
        <View style={[styles.coverTag, { backgroundColor: colors.glassSolid }]}>
          <Text variant="caption" weight="600">
            {t('detail.photos.cover')}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  center: { alignItems: 'center', justifyContent: 'center' },
  photo: { height: PHOTO_H, borderRadius: radii.inner + 6, overflow: 'hidden' },
  chip: { position: 'absolute', left: spacing.md, bottom: spacing.md },
  strip: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    height: TILE_H,
    borderRadius: radii.inner,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: { borderStyle: 'dashed', gap: 4, paddingHorizontal: spacing.xs },
  addWide: { flexDirection: 'row', gap: spacing.sm, height: 56 },
  coverTag: { position: 'absolute', left: 4, bottom: 4, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radii.pill },
});
