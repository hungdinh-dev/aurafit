/**
 * Building blocks of the Appearance screen (Appearance.dc.html – screen 40, PWA-05) and the themed
 * switch shared with Settings.
 */
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useAccentLayers } from '@/features/appConfig/accentLayers';
import { accentSourceOf, accentTokens } from '@/features/appConfig/theme';
import { decorativeSvgProps } from '@/features/auth/icons';
import { GlassSurface, Text, colors as palettes, haptics, radii, spacing, useTheme, type ThemeColors } from '@/ui';
import { useFocusRing, useGlassMode, webGlassStyle } from '@/ui/glass';

import { TEXT_SIZES, useAppearance, type TextSize, type ThemePreference } from './store';

const IS_WEB = Platform.OS === 'web';
/** Knob / thumb of switches and the size slider: white in both themes (iOS). */
const KNOB = '#FFFFFF';
/** react-native-web only: thumb color while on (its default is teal). */
const WEB_SWITCH_PROPS = IS_WEB ? ({ activeThumbColor: KNOB } as object) : null;

export type ThemedSwitchProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  /**
   * The feature does not exist on this platform (e.g. reminders on web): drawn off and dimmed,
   * the stored value is left alone.
   */
  unavailable?: boolean;
};

/** Settings switch: on = `success` track, off = `fill`, white knob; dimmed when disabled on web. */
export function ThemedSwitch({ value, onValueChange, accessibilityLabel, disabled, unavailable }: ThemedSwitchProps) {
  const { colors } = useTheme();
  const inactive = !!disabled || !!unavailable;
  return (
    // iOS dims a disabled UISwitch itself; react-native-web keeps the custom track color.
    <View style={IS_WEB && inactive ? styles.dimmed : null}>
      <Switch
        value={unavailable ? false : value}
        disabled={inactive}
        accessibilityLabel={accessibilityLabel}
        trackColor={{ true: colors.success, false: colors.fill }}
        ios_backgroundColor={colors.fill}
        thumbColor={KNOB}
        {...WEB_SWITCH_PROPS}
        onValueChange={(v) => {
          haptics.selection();
          onValueChange(v);
        }}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Theme: System / Light / Dark

const PHONE_W = 76;
const PHONE_H = 132;

/** Miniature app screen drawn with one theme's tokens. */
function MiniScreen({ c }: { c: ThemeColors }) {
  return (
    <View style={[styles.mini, { backgroundColor: c.background }]}>
      <View style={[styles.miniTitle, { backgroundColor: c.separator }]} />
      <View style={[styles.miniCard, { backgroundColor: c.surface }]}>
        <View style={[styles.miniRing, { borderColor: c.tint }]} />
      </View>
      <View style={[styles.miniRow, { backgroundColor: c.surface }]} />
      <View style={[styles.miniTabs, { backgroundColor: c.surface, borderColor: c.separator }]} />
    </View>
  );
}

function PhonePreview({ preference }: { preference: ThemePreference }) {
  const { colors } = useTheme();
  // Both schemes in the accent on screen, whichever theme the app is in now.
  const { choice, published } = useAccentLayers();
  const accent = accentSourceOf(choice) ?? published;
  const paletteOf = (scheme: 'light' | 'dark') => ({ ...palettes[scheme], ...accentTokens(accent, scheme) });
  return (
    <View style={[styles.phone, { borderColor: colors.separator }]}>
      <MiniScreen c={paletteOf(preference === 'dark' ? 'dark' : 'light')} />
      {preference === 'system' ? (
        // Right half in dark: "follows the device".
        <View style={styles.splitHalf}>
          <View style={styles.splitInner}>
            <MiniScreen c={paletteOf('dark')} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Check({ color }: { color: string }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" {...decorativeSvgProps}>
      <Path
        d="M5 12.5l4.5 4.5L19 7.5"
        fill="none"
        stroke={color}
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ThemeOption({ preference }: { preference: ThemePreference }) {
  const { t } = useTranslation('settings');
  const { colors } = useTheme();
  const selected = useAppearance((s) => s.theme === preference);
  const set = useAppearance((s) => s.set);
  const ring = useFocusRing(colors.tint);
  const label = t(`appearance.themes.${preference}`);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={() => {
        haptics.selection();
        set('theme', preference);
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.option, { opacity: pressed ? 0.75 : 1 }, ring.style, ring.style ? styles.optionRing : null]}>
      <View style={[styles.phoneRing, { borderColor: selected ? colors.tint : 'transparent' }]}>
        <PhonePreview preference={preference} />
      </View>
      <Text variant="subheadline" align="center" numberOfLines={1}>
        {label}
      </Text>
      <View
        style={[
          styles.radio,
          selected ? { backgroundColor: colors.tint, borderColor: colors.tint } : { borderColor: colors.tertiaryLabel },
        ]}>
        {selected ? <Check color={colors.onTint} /> : null}
      </View>
    </Pressable>
  );
}

/** Three phone previews as a radio group. */
export function ThemePicker() {
  const { t } = useTranslation('settings');
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('appearance.theme')}
      style={[styles.pickerCard, { backgroundColor: colors.surface }]}>
      {(['system', 'light', 'dark'] as const).map((p) => (
        <ThemeOption key={p} preference={p} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Text size: live preview + 5-step slider (radio group)

const NOTCH = 44;

function SizeNotch({ size, index, current }: { size: TextSize; index: number; current: number }) {
  const { t } = useTranslation('settings');
  const { colors } = useTheme();
  const set = useAppearance((s) => s.set);
  const ring = useFocusRing(colors.tint, 0);
  const checked = index === current;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={t('appearance.textSizeOption', { size: t(`appearance.textSizes.${size}`) })}
      accessibilityState={{ checked }}
      onPress={() => {
        haptics.selection();
        set('textSize', size);
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={[styles.notch, ring.style, ring.style ? styles.notchRing : null]}>
      {checked ? (
        <View style={styles.knob} />
      ) : (
        <View style={[styles.dot, { backgroundColor: colors.tertiaryLabel }]} />
      )}
    </Pressable>
  );
}

export function TextSizeSlider() {
  const { t } = useTranslation('settings');
  const { colors } = useTheme();
  const textSize = useAppearance((s) => s.textSize);
  const current = TEXT_SIZES.indexOf(textSize);
  return (
    <View style={styles.sliderRow}>
      <Text allowFontScaling={false} weight="600" style={styles.glyphSmall} aria-hidden>
        {t('appearance.sizeGlyph')}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('appearance.textSizeSteps')} style={styles.notches}>
        <View pointerEvents="none" style={styles.track}>
          <View style={[StyleSheet.absoluteFill, styles.trackLine, { backgroundColor: colors.fill }]} />
          <View
            style={[
              styles.trackLine,
              { backgroundColor: colors.tint, width: `${(current / (TEXT_SIZES.length - 1)) * 100}%` },
            ]}
          />
        </View>
        {TEXT_SIZES.map((size, i) => (
          <SizeNotch key={size} size={size} index={i} current={current} />
        ))}
      </View>
      <Text allowFontScaling={false} weight="600" style={styles.glyphLarge} aria-hidden>
        {t('appearance.sizeGlyph')}
      </Text>
    </View>
  );
}

/** Sample meal row at the current text size (the app's typography is already scaled). */
export function TextSizePreview() {
  const { t } = useTranslation('settings');
  return (
    <View style={styles.sizePreview}>
      <Text variant="body" weight="600">
        {t('appearance.previewTitle')}
      </Text>
      <Text variant="subheadline" color="secondary">
        {t('appearance.previewMeta')}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Display accessibility: glass tab bar over a colorful backdrop

export function GlassPreview() {
  const { t } = useTranslation(['settings', 'common']);
  const { colors, isDark } = useTheme();
  const mode = useGlassMode();
  const stops = [colors.data.protein, colors.data.carb, colors.data.water, colors.tint, colors.data.fat, colors.data.sugar];
  const tabs = (['today', 'handbook', 'train', 'me'] as const).map((k) => t(`common:tabs.${k}`));
  const bar = (
    <View style={styles.previewTabs}>
      {tabs.map((label) => (
        <Text key={label} variant="footnote" weight="600" allowFontScaling={false}>
          {label}
        </Text>
      ))}
    </View>
  );
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('settings:appearance.stageA11y', { state: t(`settings:appearance.stageState.${mode}`) })}
      style={styles.stage}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} preserveAspectRatio="none" {...decorativeSvgProps}>
        <Defs>
          <LinearGradient id="appearance-stage" x1="0" y1="0" x2="1" y2="1">
            {stops.map((c, i) => (
              <Stop key={i} offset={i / (stops.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#appearance-stage)" />
      </Svg>
      <View style={[styles.stageBlockA, { backgroundColor: colors.surface }]} />
      <View style={[styles.stageBlockB, { backgroundColor: colors.surface }]} />
      {mode === 'glass' ? (
        <GlassSurface style={styles.previewBar}>{bar}</GlassSurface>
      ) : (
        // Native GlassSurface draws Liquid Glass / blur; show the solid fallback explicitly here.
        <View style={[styles.previewBar, webGlassStyle(colors, isDark, mode)]}>{bar}</View>
      )}
    </View>
  );
}

export type ToggleRowProps = {
  title: string;
  description: string;
  /** The user's switch. */
  value: boolean;
  /** The OS setting is on: the switch shows on and cannot be turned off here. */
  system: boolean;
  onChange: (value: boolean) => void;
  systemNote: string;
};

/** Switch row with an explanation under the title (wraps freely, unlike ListRow's subtitle). */
export function ToggleRow({ title, description, value, system, onChange, systemNote }: ToggleRowProps) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleText}>
        <Text variant="body">{title}</Text>
        <Text variant="footnote" color="secondary">
          {description}
        </Text>
        {system ? (
          <Text variant="footnote" color="secondary" weight="600">
            {systemNote}
          </Text>
        ) : null}
      </View>
      <ThemedSwitch value={value || system} disabled={system} accessibilityLabel={title} onValueChange={onChange} />
    </View>
  );
}

/** Inset-grouped card without ListRow (custom content), hairlines between children. */
export function Group({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const items = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <View style={[styles.group, { backgroundColor: colors.surface }]}>
      {items.map((child, i) => (
        <View
          key={i}
          style={i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null}>
          {child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dimmed: { opacity: 0.4 },
  // theme picker
  pickerCard: {
    borderRadius: radii.group,
    paddingTop: spacing.lg,
    paddingBottom: 14,
    paddingHorizontal: spacing.sm,
    flexDirection: 'row',
    gap: spacing.xs,
  },
  option: { flex: 1, alignItems: 'center', gap: spacing.sm, minHeight: 44, borderRadius: radii.inner, paddingVertical: 2 },
  optionRing: { borderRadius: radii.inner },
  phoneRing: { borderWidth: 3, borderRadius: 19, padding: 0 },
  phone: {
    width: PHONE_W,
    height: PHONE_H,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  mini: { position: 'absolute', top: 0, bottom: 0, left: 0, width: PHONE_W, paddingVertical: 8, paddingHorizontal: 7, gap: 6 },
  miniTitle: { width: 30, height: 6, borderRadius: 3 },
  miniCard: { height: 40, borderRadius: 9, justifyContent: 'center', paddingLeft: 6 },
  miniRing: { width: 24, height: 24, borderRadius: 12, borderWidth: 4 },
  miniRow: { height: 26, borderRadius: 8 },
  miniTabs: { marginTop: 'auto', height: 14, borderRadius: 7, borderWidth: StyleSheet.hairlineWidth },
  splitHalf: { position: 'absolute', top: 0, bottom: 0, left: PHONE_W / 2, right: 0, overflow: 'hidden' },
  splitInner: { position: 'absolute', top: 0, bottom: 0, left: -PHONE_W / 2, width: PHONE_W },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  // text size
  sizePreview: { padding: spacing.lg, minHeight: 104, justifyContent: 'center', gap: spacing.xs },
  sliderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  glyphSmall: { fontSize: 13, lineHeight: 16, width: 20, textAlign: 'center' },
  glyphLarge: { fontSize: 22, lineHeight: 26, width: 24, textAlign: 'center' },
  notches: { flex: 1, flexDirection: 'row', justifyContent: 'space-between' },
  track: { position: 'absolute', left: NOTCH / 2, right: NOTCH / 2, top: NOTCH / 2 - 1, height: 2 },
  trackLine: { height: 2, borderRadius: 1 },
  notch: { width: NOTCH, height: NOTCH, alignItems: 'center', justifyContent: 'center', borderRadius: NOTCH / 2 },
  notchRing: { borderRadius: NOTCH / 2 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  knob: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: KNOB,
    boxShadow: '0 1px 2px rgba(0,0,0,0.25), 0 3px 8px rgba(0,0,0,0.2)',
  },
  // glass preview
  stage: { height: 92, overflow: 'hidden' },
  stageBlockA: { position: 'absolute', left: 12, top: 12, width: 150, height: 30, borderRadius: 10 },
  stageBlockB: { position: 'absolute', right: 12, top: 20, width: 120, height: 22, borderRadius: 8 },
  previewBar: { position: 'absolute', left: 24, right: 24, bottom: 12, height: 44, borderRadius: 22, justifyContent: 'center' },
  previewTabs: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  // rows
  toggleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  toggleText: { flex: 1, gap: 3 },
  group: { borderRadius: radii.group, overflow: 'hidden' },
});
