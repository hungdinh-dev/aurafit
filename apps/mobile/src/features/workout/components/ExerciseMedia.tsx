import { Image } from 'expo-image';
import { createElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { SymbolIcon, Text, radii, spacing, useReducedMotion, useTheme } from '@/ui';

import { creditText, exerciseMediaOf, type MediaCredit } from '../exerciseMedia';

/** Frame time of the two-frame drawings (start ↔ end position). */
const FRAME_MS = 900;
/** Drawings and photos come on white (the SVGs paint their own white page): a white tile in both themes. */
export const MEDIA_TILE = '#FFFFFF';

export interface ExerciseMediaProps {
  slug: string;
  /** Media from `exercise_media` (Supabase Storage); used when the bundled library has none. */
  mediaUrl?: string | null;
  accessibilityLabel: string;
  height?: number;
}

/**
 * Guide picture of an exercise (WRK-32): open-licensed drawings / photos (Everkinetic, wger)
 * played as a start ↔ end loop, a wger video on demand, and the credit each licence asks for.
 * Falls back to a neutral placeholder when no media is licensed for the exercise yet.
 */
export function ExerciseMedia({ slug, mediaUrl, accessibilityLabel, height = 220 }: ExerciseMediaProps) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const media = exerciseMediaOf(slug);
  const frames = media?.frames ?? (mediaUrl ? [mediaUrl] : []);

  if (frames.length === 0 && !media?.video) {
    return (
      <View
        accessible
        accessibilityLabel={`${accessibilityLabel}. ${t('exercise.mediaPlaceholder')}`}
        style={[styles.box, styles.placeholder, { height, backgroundColor: colors.surfaceNested }]}>
        <SymbolIcon name="figure.strengthtraining.traditional" size={44} color="tertiary" />
        <Text variant="footnote" color="secondary" align="center">
          {t('exercise.mediaPlaceholder')}
        </Text>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {frames.length > 0 ? (
        <FrameLoop frames={frames} height={height} accessibilityLabel={accessibilityLabel} />
      ) : null}
      {media?.video ? <ExerciseVideo video={media.video} poster={frames[0]} label={accessibilityLabel} /> : null}
      {media ? (
        <Text variant="caption" color="secondary">
          {[media.credit ? `${t('exercise.creditImage')}: ${creditText(media.credit)}` : null,
            media.video ? `${t('exercise.creditVideo')}: ${creditText(media.video.credit)}` : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}
    </View>
  );
}

/** Two frames alternate like a short animation; Reduce Motion shows the first one (tap to flip). */
function FrameLoop({ frames, height, accessibilityLabel }: { frames: readonly string[]; height: number; accessibilityLabel: string }) {
  const { t } = useTranslation('workout');
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const animate = frames.length > 1 && !reduced;

  useEffect(() => {
    if (!animate) return undefined;
    const id = setInterval(() => setIndex((i) => (i + 1) % frames.length), FRAME_MS);
    return () => clearInterval(id);
  }, [animate, frames.length]);

  return (
    <Pressable
      accessibilityRole={frames.length > 1 ? 'button' : 'image'}
      accessibilityLabel={frames.length > 1 ? `${accessibilityLabel}. ${t('exercise.framesHint')}` : accessibilityLabel}
      disabled={frames.length < 2}
      onPress={() => setIndex((i) => (i + 1) % frames.length)}
      style={[styles.box, { height, backgroundColor: MEDIA_TILE }]}>
      {frames.map((uri, i) => (
        // Every frame stays mounted (decoded once) and only the visible one is opaque: no flicker.
        <Image
          key={uri}
          source={{ uri }}
          contentFit="contain"
          style={[StyleSheet.absoluteFill, styles.frame, { opacity: i === index ? 1 : 0 }]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      ))}
    </Pressable>
  );
}

/** wger video: loaded only when asked (the files are 5–30 MB), with its size on the button. */
function ExerciseVideo({
  video,
  poster,
  label,
}: {
  video: { url: string; mb: number; credit: MediaCredit };
  poster: string | undefined;
  label: string;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  if (open && Platform.OS === 'web') {
    return createElement('video', {
      src: video.url,
      poster,
      controls: true,
      autoPlay: true,
      muted: true,
      loop: true,
      playsInline: true,
      preload: 'metadata',
      'aria-label': label,
      style: { width: '100%', maxHeight: 320, borderRadius: radii.inner, backgroundColor: '#000' },
    });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('exercise.videoA11y', { mb: video.mb })}
      onPress={() => (Platform.OS === 'web' ? setOpen(true) : void Linking.openURL(video.url))}
      style={({ pressed, hovered }) => [
        styles.videoButton,
        { backgroundColor: pressed || hovered ? colors.fill : colors.surface, borderColor: colors.separator },
      ]}>
      <SymbolIcon name="play.fill" size={16} color={colors.tintText} />
      <Text variant="subheadline" weight="600" color={colors.tintText}>
        {t('exercise.video', { mb: video.mb })}
      </Text>
    </Pressable>
  );
}

/** Small first frame for list rows, or `null` when the exercise has no picture. */
export function ExerciseThumb({ slug, size = 44 }: { slug: string; size?: number }) {
  const frame = exerciseMediaOf(slug)?.frames[0];
  if (!frame) return null;
  return (
    <View style={[styles.thumb, { width: size, height: size + 4, backgroundColor: MEDIA_TILE }]}>
      <Image source={{ uri: frame }} contentFit="contain" style={styles.thumbImage} accessibilityElementsHidden />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', borderRadius: radii.inner, overflow: 'hidden' },
  frame: { margin: spacing.md },
  placeholder: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg },
  videoButton: {
    minHeight: 44,
    borderRadius: radii.inner,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  thumb: { borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  thumbImage: { width: '86%', height: '86%' },
});
