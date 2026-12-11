import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { decorativeSvgProps } from '@/features/auth/icons';
import { GlassSurface, Text, radii, spacing, useTheme } from '@/ui';

/**
 * Welcome illustration (WelcomeSnap.dc.html, board 72): a meal under the scan frame with the
 * dishes and calories the photo log recognises. An example, not data – one image for VoiceOver.
 */
export function WelcomeHero() {
  const { t } = useTranslation('auth');
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('welcome.demoLabel')} style={styles.hero}>
      <Svg width={260} height={260} viewBox="0 0 260 260" style={styles.art} {...decorativeSvgProps}>
        <Circle cx={134} cy={134} r={104} fill={colors.surfaceNested} />
        <Circle cx={130} cy={130} r={104} fill={colors.surface} />
        <Circle cx={130} cy={130} r={88} fill={colors.data.fat} opacity={0.55} />
        <Path
          d="M62 150c18-12 34 8 52-3s34 10 52-2 26 5 38 0M70 168c18-10 32 8 50-2s34 8 50-3 22 4 32 2"
          stroke={colors.label}
          strokeOpacity={0.55}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
        <Circle cx={104} cy={104} r={16} fill={colors.data.sugar} opacity={0.8} />
        <Circle cx={150} cy={96} r={18} fill={colors.data.sugar} opacity={0.7} />
        <Circle cx={166} cy={134} r={7} fill={colors.data.fiber} />
        <Circle cx={96} cy={140} r={6} fill={colors.data.fiber} />
        <Circle cx={134} cy={176} r={6} fill={colors.data.fiber} />
        <Path
          d="M14 52V30a16 16 0 0 1 16-16h22M208 14h22a16 16 0 0 1 16 16v22M246 208v22a16 16 0 0 1-16 16h-22M52 246H30a16 16 0 0 1-16-16v-22"
          stroke={colors.tint}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
      <GlassSurface style={[styles.pill, styles.pillTop]}>
        <Text variant="metric" style={styles.kcal}>
          {t('welcome.demoItem1Kcal')}
        </Text>
        <Text variant="caption" color="secondary">
          {t('welcome.demoItem1')}
        </Text>
      </GlassSurface>
      <GlassSurface style={[styles.pill, styles.pillBottom]}>
        <Text variant="metric" style={styles.kcal}>
          {t('welcome.demoItem2Kcal')}
        </Text>
        <Text variant="caption" color="secondary">
          {t('welcome.demoItem2')}
        </Text>
      </GlassSurface>
      <View style={[styles.total, { backgroundColor: colors.tintSoft }]}>
        <Text variant="footnote" weight="600" color="tint">
          {t('welcome.demoTotal')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 300, alignItems: 'center', justifyContent: 'center' },
  art: { position: 'absolute', top: 0 },
  pill: { position: 'absolute', borderRadius: radii.inner, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, gap: 1 },
  pillTop: { left: 0, top: 36 },
  pillBottom: { right: 0, top: 168 },
  kcal: { fontSize: 18, lineHeight: 22 },
  total: { position: 'absolute', bottom: 0, borderRadius: 999, paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.md },
});
