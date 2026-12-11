import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { Button, GlassSurface, MIN_TOUCH, SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import { useFocusRing } from './focusRing';

export type TrayBarProps = {
  /** "3 món · 650 kcal". */
  summary: string;
  /** "Còn 1.250 kcal hôm nay" / "Vượt 120 kcal" – or null. */
  note: string | null;
  noteColor?: string;
  onOpen: () => void;
  openLabel: string;
  onSave: () => void;
  saveTitle: string;
  saveLabel: string;
  saving?: boolean;
  saveDisabled?: boolean;
};

/**
 * Sticky bar at the bottom of the "Thêm món" sheet while the tray has foods: the summary opens the
 * review list, "Lưu" saves the meal at once (MyFitnessPal multi-add / Lose It! "Log" bar).
 */
export function TrayBar({ summary, note, noteColor, onOpen, openLabel, onSave, saveTitle, saveLabel, saving, saveDisabled }: TrayBarProps) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const ring = useFocusRing(colors.tint);
  return (
    <GlassSurface style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={openLabel}
        onPress={onOpen}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [
          styles.summary,
          { backgroundColor: pressed ? colors.fill : hovered && Platform.OS === 'web' ? colors.tintSoft : 'transparent' },
          ring.style,
        ]}>
        <View style={[styles.icon, { backgroundColor: colors.tintSoft }]}>
          <SymbolIcon name="fork.knife" size={16} color={colors.tintText} weight="semibold" />
        </View>
        <View style={styles.texts}>
          <Text variant="headline" numberOfLines={1}>
            {summary}
          </Text>
          {note ? (
            <Text variant="footnote" color={noteColor ?? 'secondary'} numberOfLines={1}>
              {note}
            </Text>
          ) : null}
        </View>
        <SymbolIcon name="chevron.up" size={13} color="tertiary" weight="semibold" />
      </Pressable>
      <Button
        title={saveTitle}
        accessibilityLabel={saveLabel}
        size="medium"
        block={false}
        loading={saving}
        disabled={saveDisabled}
        onPress={onSave}
        style={styles.save}
      />
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    minHeight: 60,
    borderRadius: radii.inner + 2,
    padding: spacing.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  summary: {
    flex: 1,
    minHeight: MIN_TOUCH + 4,
    borderRadius: radii.inner,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.sm,
  },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 1 },
  save: { paddingHorizontal: spacing.lg },
});
