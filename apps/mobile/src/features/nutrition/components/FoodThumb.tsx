import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { Skeleton, useReducedMotion, useTheme } from '@/ui';

import { useMealPhotoUrl, useSystemFoodImages } from '../api';
import { systemFoodImage } from '../foodImages';
import { foodVisual, type FoodCategory } from '../foodVisual';

/** Soft tile color per category (decorative; the emoji carries the meaning). */
function tileColor(category: FoodCategory | null, data: Record<string, string>): string {
  switch (category) {
    case 'noodleSoup':
    case 'noodleDry':
    case 'snack':
      return data.fat!;
    case 'rice':
    case 'breadSticky':
      return data.carb!;
    case 'protein':
    case 'dairyGym':
      return data.protein!;
    case 'vegetable':
    case 'fruit':
      return data.fiber!;
    case 'drink':
      return data.water!;
    case 'condiment':
      return data.sugar!;
    default:
      return data.sleep!;
  }
}

export type FoodThumbProps = {
  name: string;
  builtinId?: string | null;
  category?: FoodCategory | null;
  /** Storage path of the user's own photo (a meal, or a food they made); wins over everything. */
  photoPath?: string | null;
  /** Side of the square tile; the height of a `cover`. */
  size?: number;
  /**
   * `tile` (default): a rounded square for list rows. `cover`: fills its parent's width at `size`
   * pt tall with square corners and a larger emoji – the picture of a food card (the card clips it).
   */
  variant?: 'tile' | 'cover';
};

/**
 * Leading picture of a food / meal row: the user's photo when there is one, else the food's system
 * picture set by admins or the photo shipped with the app (`foodImages.ts`), else the dish emoji on
 * a soft category-colored tile. The "Thêm món" card and the food detail both draw it, so a picture changed inside shows outside too.
 * Decorative – rows already say the dish name.
 */
export function FoodThumb({ name, builtinId, category, photoPath, size = 40, variant = 'tile' }: FoodThumbProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const url = useMealPhotoUrl(photoPath ?? null);
  const [failed, setFailed] = useState(false);
  // The URL that failed to load: a new picture set later is tried again.
  const [failedSystem, setFailedSystem] = useState<string | null>(null);
  const uploaded = useSystemFoodImages();
  const system = systemFoodImage(builtinId, uploaded.data);
  const visual = foodVisual({ name, builtinId, category });
  const cover = variant === 'cover';
  const radius = cover ? 0 : Math.round(size * 0.28);
  const box = cover ? { alignSelf: 'stretch' as const, height: size } : { width: size, height: size, borderRadius: radius };
  const emoji = Math.round(size * (cover ? 0.46 : 0.55));
  const emojiLine = Math.round(cover ? emoji * 1.27 : size * 0.7);

  if (photoPath && !failed) {
    return (
      <View
        style={[styles.box, box, { backgroundColor: colors.surfaceNested }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        {url.isLoading ? <Skeleton width={cover ? '100%' : size} height={size} radius={radius} /> : null}
        {url.data ? (
          <Image
            source={{ uri: url.data }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            accessible={false}
            transition={reduced ? 0 : 150}
            onError={() => setFailed(true)}
          />
        ) : null}
      </View>
    );
  }

  if (system && system !== failedSystem) {
    return (
      <View
        style={[styles.box, box, { backgroundColor: colors.surfaceNested }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <Image
          source={{ uri: system }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessible={false}
          transition={reduced ? 0 : 150}
          onError={() => setFailedSystem(system)}
        />
      </View>
    );
  }

  return (
    <View
      style={[styles.box, box, { backgroundColor: `${tileColor(visual.category, colors.data)}2E` }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {/* Plain RN Text: emoji must not take the app's text color or font weight. */}
      <RNText style={{ fontSize: emoji, lineHeight: emojiLine }} allowFontScaling={false}>
        {visual.emoji}
      </RNText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
