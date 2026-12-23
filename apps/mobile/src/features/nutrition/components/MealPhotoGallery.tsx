import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import {
  BottomSheet,
  Skeleton,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  motion,
  radii,
  spacing,
  useReducedMotion,
  useTheme,
} from '@/ui';

import { useAddMealPhoto, useMealPhotoUrl, useRemoveMealPhoto, useSetMealCover, type MealWithItems } from '../api';
import { compressMealPhoto, pickMealPhoto } from '../draft';
import { MAX_MEAL_PHOTOS, MEAL_THUMB_EDGE, mealPhotoPaths, mealThumbPathOf } from '../mealPhotos';
import { photoTarget, slotPhotos } from '../slotMeals';

const PHOTO_H = 320;
const TILE_H = 88;

type Props = {
  /** The slot's entries; each photo belongs to one of them. */
  entries: readonly MealWithItems[];
  /** Dish names, for the photo's description. */
  names: string;
  onMessage: (text: string) => void;
};

/**
 * Photos of a meal slot (NUT-24 / NUT-25, canvas 61d): a strip with the photos of all its entries
 * and "Thêm ảnh" while the slot has fewer than 3. Tapping a thumbnail offers view (in a sheet) /
 * make cover / remove; the cover is the one the entry shows in the diary. New photos are compressed
 * on the device (≤ 1024 px JPEG + 320 px thumbnail).
 */
export function MealPhotoGallery({ entries, names, onMessage }: Props) {
  const { t } = useTranslation(['nutrition', 'common']);
  const { colors } = useTheme();
  const add = useAddMealPhoto();
  const remove = useRemoveMealPhoto();
  const cover = useSetMealCover();
  const photos = slotPhotos(entries);
  const target = photoTarget(entries);
  const left = MAX_MEAL_PHOTOS - photos.length;
  // The sheet keeps the last photo while it slides out.
  const [viewing, setViewing] = useState<string | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const busy = add.isPending || remove.isPending || cover.isPending;

  const addPhoto = async () => {
    if (!target) return;
    const from = await dialog.choose<'camera' | 'library'>({
      title: t('nutrition:detail.photos.addTitle'),
      message: t('nutrition:detail.photos.addMessage', { left }),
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
      await add.mutateAsync({ meal: target, photoUri, thumbUri });
      haptics.success();
      onMessage(t('nutrition:detail.photos.added'));
    } catch {
      haptics.error();
      onMessage(t('nutrition:detail.photos.error'));
    }
  };

  const openTile = async (index: number) => {
    const photo = photos[index];
    if (!photo) return;
    const { meal, path, isCover } = photo;
    const choice = await dialog.choose<'view' | 'cover' | 'remove'>({
      title: t('nutrition:detail.photos.tileTitle', { n: index + 1, total: photos.length }),
      options: [
        { label: t('nutrition:detail.photos.view'), value: 'view' as const },
        ...(!isCover ? [{ label: t('nutrition:detail.photos.makeCover'), value: 'cover' as const }] : []),
        { label: t('nutrition:detail.photos.remove'), value: 'remove' as const, destructive: true },
      ],
      cancelLabel: t('common:actions.cancel'),
    });
    if (choice === 'view') {
      setViewing(path);
      setViewOpen(true);
      return;
    }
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
      message: isCover && mealPhotoPaths(meal).length > 1 ? t('nutrition:detail.photos.removeCoverBody') : t('nutrition:detail.photos.removeBody'),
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
    <>
      <View style={styles.strip} accessibilityLabel={t('nutrition:detail.photos.stripA11y', { count: photos.length, max: MAX_MEAL_PHOTOS })}>
        {photos.map((p, i) => (
          <PhotoTile
            key={p.path}
            path={p.path}
            cover={p.isCover}
            label={t('nutrition:detail.photos.tileA11y', { n: i + 1, total: photos.length })}
            disabled={busy}
            onPress={() => void openTile(i)}
          />
        ))}
        {target ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('nutrition:detail.photos.addA11y', { left })}
            accessibilityState={{ disabled: busy, busy: add.isPending }}
            disabled={busy}
            onPress={() => void addPhoto()}
            style={({ pressed }) => [
              styles.tile,
              styles.addTile,
              photos.length === 0 && styles.addWide,
              { borderColor: colors.separator, opacity: pressed ? 0.6 : 1 },
            ]}>
            {add.isPending ? (
              <ActivityIndicator color={colors.secondaryLabel} />
            ) : (
              <>
                <SymbolIcon name="camera" size={20} color="secondary" />
                <Text variant="footnote" color="secondary" align="center">
                  {photos.length === 0
                    ? t('nutrition:detail.photos.addFirst')
                    : t('nutrition:detail.photos.addMore', { left })}
                </Text>
              </>
            )}
          </Pressable>
        ) : null}
        {/* Tiles keep a third of the width each, however many there are. */}
        {photos.length > 0
          ? Array.from({ length: MAX_MEAL_PHOTOS - photos.length - (target ? 1 : 0) }, (_, i) => <View key={`gap-${i}`} style={styles.gap} />)
          : null}
      </View>
      <BottomSheet
        visible={viewOpen}
        onClose={() => setViewOpen(false)}
        title={t('nutrition:slot.photoTitle')}
        scroll={false}>
        {viewing ? <LargePhoto key={viewing} path={viewing} label={t('nutrition:detail.photoA11y', { items: names })} /> : null}
      </BottomSheet>
    </>
  );
}

function LargePhoto({ path, label }: { path: string; label: string }) {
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
          contentFit="contain"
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
    </View>
  );
}

function PhotoTile({
  path,
  cover,
  label,
  disabled,
  onPress,
}: {
  path: string;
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
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: colors.surfaceNested, borderColor: 'transparent', opacity: pressed ? 0.7 : 1 },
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
  center: { alignItems: 'center', justifyContent: 'center' },
  photo: { height: PHOTO_H, borderRadius: radii.inner + 6, overflow: 'hidden' },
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
  gap: { flex: 1 },
  addTile: { borderStyle: 'dashed', gap: 4, paddingHorizontal: spacing.xs },
  addWide: { flexDirection: 'row', gap: spacing.sm, height: 56 },
  coverTag: { position: 'absolute', left: 4, bottom: 4, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radii.pill },
});
