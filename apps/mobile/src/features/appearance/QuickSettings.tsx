import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type HostInstance } from 'react-native';

import { useAccentLayers } from '@/features/appConfig/accentLayers';
import { THEME_PRESETS, isHexChoice, presetOnScreen } from '@/features/appConfig/theme';
import { LANGUAGES, useLanguage, type Language } from '@/i18n';
import { useUser } from '@/lib/auth';
import { sfx } from '@/lib/sfx';
import {
  Button,
  GlassButton,
  LineIcon,
  MIN_TOUCH,
  Popover,
  SegmentedControl,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { useAccountAccent } from './accountAccent';
import { Swatch } from './AccentPicker';
import { useAppearance } from './store';

/**
 * "Tuỳ chỉnh nhanh" (UI-08, canvas H1f): a header button with a small card for the sound effects,
 * the language and the account's colour. The same settings as Settings and Giao diện, one tap away.
 */
export function QuickSettingsButton() {
  const { t } = useTranslation('settings');
  const buttonRef = useRef<HostInstance>(null);
  const [anchorBottom, setAnchorBottom] = useState(0);
  const [open, setOpen] = useState(false);
  return (
    <>
      <View ref={buttonRef} collapsable={false}>
        <GlassButton
          symbol="slider.horizontal.3"
          accessibilityLabel={t('quick.title')}
          expanded={open}
          onPress={() =>
            buttonRef.current?.measureInWindow((_x, y, _width, height) => {
              setAnchorBottom(y + height);
              setOpen(true);
            })
          }
        />
      </View>
      <Popover visible={open} onClose={() => setOpen(false)} anchorBottom={anchorBottom} accessibilityLabel={t('quick.title')}>
        <SoundRow />
        <Divider />
        <LanguageRow />
        <Divider />
        <ColorRows />
        <Divider />
        <MoreRow onClose={() => setOpen(false)} />
      </Popover>
    </>
  );
}

function RowIcon({ name, dimmed = false }: { name: SFSymbol; dimmed?: boolean }) {
  return <LineIcon name={name} size={22} color={dimmed ? 'secondary' : 'label'} />;
}

function Divider() {
  const { colors } = useTheme();
  return <View style={[styles.divider, { backgroundColor: colors.separator }]} />;
}

/** The whole row is the switch, so it is easy to hit. */
function SoundRow() {
  const { t } = useTranslation('settings');
  const { colors } = useTheme();
  const on = useAppearance((s) => s.soundEffects);
  const set = useAppearance((s) => s.set);
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      role="switch"
      aria-checked={on}
      accessibilityLabel={t('appearance.soundEffects')}
      onPress={() => {
        haptics.selection();
        set('soundEffects', !on);
        if (!on) sfx.play('tick');
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.row, ring.style, ring.style ? styles.focusTop : null, { opacity: pressed ? 0.75 : 1 }]}>
      <RowIcon name={on ? 'speaker.wave.2.fill' : 'speaker.slash.fill'} dimmed={!on} />
      <View style={styles.text}>
        <Text variant="body">{t('appearance.soundEffects')}</Text>
        <Text variant="footnote" color="secondary">
          {on ? t('quick.soundOn') : t('quick.soundOff')}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: on ? colors.success : colors.fill }]}>
        <View style={[styles.knob, on ? styles.knobOn : null]} />
      </View>
    </Pressable>
  );
}

function LanguageRow() {
  const { t } = useTranslation(['settings', 'common']);
  const [language, setLanguage] = useLanguage();
  // The other language is a separate download on web: show the pick at once, drop it when done (or failed).
  const [picked, setPicked] = useState<Language | null>(null);
  return (
    <View style={styles.row}>
      <RowIcon name="globe" />
      <Text variant="body" style={styles.text}>
        {t('settings:language')}
      </Text>
      <SegmentedControl
        accessibilityLabel={t('settings:language')}
        segmentWidth={56}
        segmentHeight={MIN_TOUCH}
        value={picked ?? language}
        onChange={(l) => {
          setPicked(l);
          void setLanguage(l).finally(() => setPicked(null));
        }}
        options={LANGUAGES.map((l) => ({
          value: l,
          label: t(`common:language.${l}Short`),
          accessibilityLabel: t(`common:language.${l}`),
        }))}
      />
    </View>
  );
}

function ColorRows() {
  const { t } = useTranslation(['settings', 'common']);
  const { colors, scheme } = useTheme();
  const signedIn = !!useUser();
  const published = useAccentLayers((s) => s.published);
  const { ready, choice, saving, failed, pick } = useAccountAccent();
  const current = presetOnScreen(choice, published);
  const name = current ? t(`appearance.color.names.${current.key}`) : isHexChoice(choice) ? choice : '';
  return (
    <>
      <View style={styles.row}>
        <RowIcon name="paintpalette" />
        <Text variant="body" style={styles.text}>
          {t('appearance.color.title')}
        </Text>
        {signedIn ? (
          <Text variant="subheadline" color="secondary" accessibilityLiveRegion="polite">
            {saving ? t('appearance.color.saving') : name}
          </Text>
        ) : null}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('appearance.color.title')} style={styles.swatches}>
        {THEME_PRESETS.map((p) => {
          const selected = signedIn && current?.key === p.key;
          return (
            <Swatch
              key={p.key}
              name={t(`appearance.color.names.${p.key}`)}
              color={p[scheme]}
              selected={selected}
              disabled={!ready}
              showName={false}
              onPress={() => {
                haptics.selection();
                if (!selected) pick(p.key);
              }}
            />
          );
        })}
      </View>
      {failed && !saving ? (
        <View accessibilityRole="alert" style={[styles.failed, { backgroundColor: colors.destructiveSoft }]}>
          <View style={styles.text}>
            <Text variant="subheadline" weight="600" color="destructive">
              {t('appearance.color.failedTitle')}
            </Text>
            <Text variant="footnote">{t('quick.colorFailed')}</Text>
          </View>
          <Button title={t('common:actions.retry')} variant="gray" size="medium" onPress={() => pick(failed.choice)} />
        </View>
      ) : null}
      {signedIn ? null : (
        <Text variant="footnote" color="secondary" style={styles.guest}>
          {t('quick.colorGuest')}
        </Text>
      )}
    </>
  );
}

function MoreRow({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('settings');
  const { colors } = useTheme();
  const router = useRouter();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => {
        haptics.selection();
        onClose();
        router.push('/settings/appearance');
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.row, ring.style, ring.style ? styles.focusBottom : null, { opacity: pressed ? 0.5 : 1 }]}>
      <Text variant="subheadline" weight="600" color="tint" style={styles.text}>
        {t('quick.more')}
      </Text>
      <LineIcon name="chevron.right" size={18} color="tertiary" />
    </Pressable>
  );
}

const KNOB = '#FFFFFF';
const KNOB_SIZE = 27;
const TRACK_WIDTH = 51;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  focusTop: { borderTopLeftRadius: radii.group, borderTopRightRadius: radii.group },
  focusBottom: { borderBottomLeftRadius: radii.group, borderBottomRightRadius: radii.group },
  text: { flex: 1, minWidth: 0 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: spacing.lg },
  track: { width: TRACK_WIDTH, height: KNOB_SIZE + 4, borderRadius: radii.pill, padding: 2 },
  knob: { width: KNOB_SIZE, height: KNOB_SIZE, borderRadius: radii.pill, backgroundColor: KNOB, boxShadow: '0 2px 6px rgba(0,0,0,0.2)' },
  knobOn: { transform: [{ translateX: TRACK_WIDTH - KNOB_SIZE - 4 }] },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.xs, paddingHorizontal: 10, paddingBottom: spacing.sm },
  failed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    paddingVertical: spacing.sm,
    paddingLeft: 14,
    paddingRight: spacing.sm,
    borderRadius: radii.inner,
  },
  guest: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
});
