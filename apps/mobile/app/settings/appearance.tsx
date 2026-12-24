import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AccentPicker } from '@/features/appearance/AccentPicker';
import { useAccountAccent } from '@/features/appearance/accountAccent';
import {
  GlassPreview,
  Group,
  TextSizePreview,
  TextSizeSlider,
  ThemePicker,
  ThemedSwitch,
  ToggleRow,
} from '@/features/appearance/components';
import { TEXT_SIZE_BODY, useAppearance } from '@/features/appearance/store';
import { useSystemAccessibility } from '@/features/appearance/useSystemAccessibility';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { useUser } from '@/lib/auth';
import { sfx } from '@/lib/sfx';
import { Button, Screen, Text, spacing, useTheme } from '@/ui';

/**
 * Giao diện – AppearanceColor.dc.html (screen 40b · PWA-05, UI-05): theme, the account's own colour,
 * text size, transparency, contrast. The colour belongs to the account, everything else to the device.
 */
export default function AppearanceScreen() {
  const { t } = useTranslation('settings');
  const { scheme } = useTheme();
  const prefs = useAppearance();
  const os = useSystemAccessibility();
  const signedIn = !!useUser();
  const { choice } = useAccountAccent();

  const themeNote =
    prefs.theme === 'system'
      ? t('appearance.themeNoteSystem', { scheme: t(`appearance.schemeInline.${scheme}`) })
      : t('appearance.themeNoteForced', { scheme: t(`appearance.schemeInline.${prefs.theme}`) });
  const sizeNote = prefs.followSystemTextSize
    ? t('appearance.sizeNoteSystem')
    : t('appearance.sizeNoteManual', {
        size: t(`appearance.textSizes.${prefs.textSize}`),
        px: TEXT_SIZE_BODY[prefs.textSize],
      });

  return (
    <>
      <BackHeader />
      <Screen title={t('appearance.title')}>
        <Section title={t('appearance.theme')} note={themeNote}>
          <ThemePicker />
        </Section>

        {signedIn ? (
          <Section
            title={t('appearance.color.title')}
            note={choice === null ? t('appearance.color.noteDefault') : t('appearance.color.noteOwn')}>
            <AccentPicker />
          </Section>
        ) : null}

        <Section title={t('appearance.textSize')} note={sizeNote}>
          <Group>
            <TextSizePreview />
            {prefs.followSystemTextSize ? null : <TextSizeSlider />}
            <View style={styles.switchRow}>
              <Text variant="body" style={styles.flex}>
                {t('appearance.followSystemSize')}
              </Text>
              <ThemedSwitch
                value={prefs.followSystemTextSize}
                accessibilityLabel={t('appearance.followSystemSize')}
                onValueChange={(v) => prefs.set('followSystemTextSize', v)}
              />
            </View>
          </Group>
        </Section>

        <Section title={t('appearance.display')}>
          <Group>
            <GlassPreview />
            <ToggleRow
              title={t('appearance.reduceTransparency')}
              description={
                Platform.OS === 'web' ? t('appearance.reduceTransparencyNoteWeb') : t('appearance.reduceTransparencyNote')
              }
              value={prefs.reduceTransparency}
              system={os.reduceTransparency}
              systemNote={t('appearance.onInSystem')}
              onChange={(v) => prefs.set('reduceTransparency', v)}
            />
            <ToggleRow
              title={t('appearance.increaseContrast')}
              description={t('appearance.increaseContrastNote')}
              value={prefs.increaseContrast}
              system={os.increaseContrast}
              systemNote={t('appearance.onInSystem')}
              onChange={(v) => prefs.set('increaseContrast', v)}
            />
          </Group>
        </Section>

        <Section title={t('appearance.sound')} note={t('appearance.soundNote')}>
          <Group>
            <ToggleRow
              title={t('appearance.soundEffects')}
              description={t('appearance.soundEffectsNote')}
              value={prefs.soundEffects}
              system={false}
              systemNote=""
              onChange={(v) => {
                prefs.set('soundEffects', v);
                if (v) sfx.play('tick');
              }}
            />
            {prefs.soundEffects ? (
              <View style={styles.previewRow}>
                <Button title={t('appearance.soundTry')} symbol="play.fill" variant="gray" size="small" onPress={() => sfx.play('fanfare')} />
              </View>
            ) : null}
          </Group>
        </Section>
      </Screen>
    </>
  );
}

/** Caption above a custom group + optional footnote below (GroupedList look). */
function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.caption}>
        {title}
      </Text>
      {children}
      {note ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  previewRow: { flexDirection: 'row', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  section: { gap: 6 },
  caption: { paddingHorizontal: spacing.lg },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  flex: { flex: 1 },
});
