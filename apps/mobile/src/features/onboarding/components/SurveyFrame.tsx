import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SECTION_LABELS, pickText } from '@/features/appConfig/survey';
import { useLanguage } from '@/i18n';
import { EnterScrollView, GlassButton, Text, spacing, useTheme } from '@/ui';

import type { SectionProgress } from '../draft';

/**
 * Layout of every survey screen (OnbFocus … OnbSave): header row (glass back button, progress),
 * scrolling content (with the shared screen entrance, like `Screen`), and a footer pinned above the
 * home indicator / keyboard for the main action.
 */
export function SurveyFrame({
  onBack,
  backLabel,
  progress,
  headerRight,
  footer,
  children,
  gap = spacing.xl,
}: {
  /** Omit to hide the back button (first question of a signed-in onboarding without history). */
  onBack?: () => void;
  backLabel?: string;
  progress?: { sections: SectionProgress[]; current: number; total: number };
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  gap?: number;
}) {
  const { t } = useTranslation('onboarding');
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.fill, { backgroundColor: colors.background }]}>
      <EnterScrollView
        style={styles.fill}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.sm, gap }]}>
        <View style={styles.header}>
          {onBack ? (
            <GlassButton symbol="chevron.left" accessibilityLabel={backLabel ?? t('survey.back')} onPress={onBack} />
          ) : (
            <View style={styles.headerSpacer} />
          )}
          {progress ? <SectionBar {...progress} /> : <View style={styles.flex} />}
          {headerRight}
        </View>
        {children}
      </EnterScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            { paddingBottom: insets.bottom + spacing.md, backgroundColor: colors.background, borderTopColor: colors.separator },
          ]}>
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

/** Progress in four named parts (Mục tiêu · Cơ thể · Nhịp sống · Kế hoạch) + "3/10". */
function SectionBar({ sections, current, total }: { sections: SectionProgress[]; current: number; total: number }) {
  const { t } = useTranslation('onboarding');
  const { colors } = useTheme();
  const [lang] = useLanguage();
  const currentSection = sections.find((s) => s.current);
  const reached = sections.reduce((n, s) => n + s.filled, 0);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('survey.progressLabel', {
        current,
        total,
        section: currentSection ? pickText(SECTION_LABELS[currentSection.section], lang) : '',
      })}
      accessibilityValue={{ min: 0, max: total, now: reached }}
      style={styles.bar}>
      <View style={styles.segments}>
        {sections.map((s) => (
          <View key={s.section} style={styles.segmentCol}>
            <View style={[styles.track, { backgroundColor: colors.fill }]}>
              <View
                style={[styles.fillBar, { backgroundColor: colors.tint, width: `${Math.round((s.filled / s.count) * 100)}%` }]}
              />
            </View>
            <Text variant="caption" color={s.current ? 'label' : 'secondary'} weight={s.current ? '600' : undefined} numberOfLines={1}>
              {pickText(SECTION_LABELS[s.section], lang)}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="footnote" color="secondary" style={styles.count}>
        {t('survey.count', { current, total })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.gutter, paddingBottom: spacing.xl, flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  headerSpacer: { width: 0 },
  bar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  segments: { flex: 1, flexDirection: 'row', gap: spacing.xs },
  segmentCol: { flex: 1, gap: spacing.xs },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fillBar: { height: 4, borderRadius: 2 },
  count: { minWidth: 36, textAlign: 'right' },
  footer: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
