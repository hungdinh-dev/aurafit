import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { deriveAccent, hexToHsl, hslToHex, isNearDanger } from '@/features/appConfig/color';
import { accentSourceOf, accentTokens, isHexChoice } from '@/features/appConfig/theme';
import {
  BottomSheet,
  Button,
  ProgressRing,
  Text,
  TextField,
  colors as palettes,
  radii,
  spacing,
  useTheme,
  type ColorSchemeName,
} from '@/ui';

import { ColorSlider } from './ColorSlider';

const HUES = ['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FF0000'] as const;
/** Lightness range of the slider, in percent. Outside it every hue is near black or white. */
const LIGHT_MIN = 15;
const LIGHT_MAX = 85;
/** Moving a slider on a grey keeps it a colour: below this the hue would not show. */
const MIN_SATURATION = 0.35;

/** `b146c2` / ` #b146c2 ` → `#B146C2`; null while it is not six hex digits. */
export function parseHexInput(text: string): string | null {
  const value = `#${text.trim().replace(/^#/, '')}`.toUpperCase();
  return isHexChoice(value) ? value : null;
}

export type CustomColorSheetProps = {
  visible: boolean;
  /** Colour to start from (`#RRGGBB`). */
  start: string;
  onClose: () => void;
  onUse: (hex: string) => void;
};

/** "Tự chọn màu" (AppearanceCustomColor.dc.html, 40d): sliders or a code, previewed on both themes. */
export function CustomColorSheet({ visible, start, onClose, onUse }: CustomColorSheetProps) {
  const { t } = useTranslation('settings');
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('appearance.custom.title')} maxHeight={0.94}>
      {/* The sheet unmounts its content when closed, so reopening begins from the colour in use. */}
      <Editor start={start} onClose={onClose} onUse={onUse} />
    </BottomSheet>
  );
}

function Editor({ start, onClose, onUse }: Omit<CustomColorSheetProps, 'visible'>) {
  const { t } = useTranslation(['settings', 'common']);
  const { colors, scheme } = useTheme();
  // Hue and saturation are kept apart from the hex: near black or white the hex forgets them.
  const [color, setColor] = useState(() => ({ hex: start, ...hexToHsl(start) }));
  /** The code as typed while it is not a colour yet. */
  const [typed, setTyped] = useState<string | null>(null);

  const { hex, h, s, l } = color;
  const invalid = typed !== null && parseHexInput(typed) === null;
  const percent = Math.min(LIGHT_MAX, Math.max(LIGHT_MIN, Math.round(l * 100)));

  const slide = (nextHue: number, nextPercent: number) => {
    const next = { h: nextHue, s: Math.max(s, MIN_SATURATION), l: nextPercent / 100 };
    setColor({ hex: hslToHex(next), ...next });
    setTyped(null);
  };
  const type = (text: string) => {
    setTyped(text);
    const parsed = parseHexInput(text);
    if (parsed) setColor({ hex: parsed, ...hexToHsl(parsed) });
  };

  const shades = deriveAccent(hex);
  const lighter = shades.dark !== hex;
  const darker = shades.light !== hex;
  const note = invalid
    ? t('appearance.custom.hexError')
    : t(`appearance.custom.${lighter && darker ? 'adjustedBoth' : lighter ? 'adjustedDark' : darker ? 'adjustedLight' : 'reads'}`);

  return (
    <>
      <View style={styles.previews}>
        <Preview hex={hex} scheme="dark" />
        <Preview hex={hex} scheme="light" />
      </View>
      <ColorSlider
        label={t('appearance.custom.hue')}
        min={0}
        max={359}
        value={h}
        onChange={(v) => slide(v, percent)}
        stops={HUES}
        thumbColor={hslToHex({ h, s: 1, l: 0.5 })}
        formatValue={(v) => `${v}°`}
      />
      <ColorSlider
        label={t('appearance.custom.lightness')}
        min={LIGHT_MIN}
        max={LIGHT_MAX}
        value={percent}
        onChange={(v) => slide(h, v)}
        stops={[LIGHT_MIN / 100, 0.5, LIGHT_MAX / 100].map((x) => hslToHex({ h, s, l: x }))}
        thumbColor={hex}
        formatValue={(v) => `${v}%`}
      />
      <View style={styles.codeRow}>
        <Text variant="body" style={styles.flex}>
          {t('appearance.custom.code')}
        </Text>
        <View style={[styles.swatch, { backgroundColor: hex }]} />
        <TextField
          accessibilityLabel={t('appearance.custom.code')}
          value={typed ?? hex}
          onChangeText={type}
          onBlur={() => !invalid && setTyped(null)}
          error={invalid}
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          maxLength={7}
          style={[styles.code, { backgroundColor: colors.surfaceNested }]}
        />
      </View>
      <View accessibilityLiveRegion="polite" style={styles.note}>
        <Text variant="footnote" color={invalid ? 'destructive' : 'secondary'}>
          {note}
        </Text>
        {!invalid && isNearDanger(hex) ? (
          <Text variant="footnote" color="warning">
            {t('appearance.custom.nearDanger')}
          </Text>
        ) : null}
      </View>
      <View style={styles.actions}>
        <Button
          title={t('appearance.custom.use')}
          disabled={invalid}
          onPress={() => onUse(hex)}
          style={{ backgroundColor: shades[scheme] }}
        />
        <Button title={t('common:actions.cancel')} variant="plain" size="medium" block onPress={onClose} />
      </View>
    </>
  );
}

/** Ring, button and text link in the picked colour on one theme's page background. */
function Preview({ hex, scheme }: { hex: string; scheme: ColorSchemeName }) {
  const { t } = useTranslation('settings');
  const { colors } = useTheme();
  const base = palettes[scheme];
  const accent = accentTokens(accentSourceOf(hex), scheme);
  const name = t(`appearance.custom.${scheme === 'dark' ? 'onDark' : 'onLight'}`);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('appearance.custom.previewA11y', { scheme: name })}
      style={[styles.preview, { backgroundColor: base.background, borderColor: colors.separator }]}>
      <Text variant="caption" color={base.secondaryLabel}>
        {name}
      </Text>
      <ProgressRing progress={0.65} size={56} strokeWidth={6} color={accent.tint} trackColor={base.fill} />
      <View style={[styles.previewButton, { backgroundColor: accent.tint }]}>
        <Text variant="footnote" weight="600" color={accent.onTint} numberOfLines={1}>
          {t('appearance.color.sampleButton')}
        </Text>
      </View>
      <Text variant="footnote" weight="600" color={accent.tintText} numberOfLines={1}>
        {t('appearance.custom.sampleLink')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  previews: { flexDirection: 'row', gap: 10 },
  preview: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radii.inner,
    borderWidth: StyleSheet.hairlineWidth,
  },
  previewButton: {
    alignSelf: 'stretch',
    minHeight: 36,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  code: { width: 124, height: 44, textAlign: 'center' },
  // Room for the note and the hint, so the buttons do not jump while dragging.
  note: { minHeight: 56, gap: 2 },
  actions: { gap: spacing.xs },
});
