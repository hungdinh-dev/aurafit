import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { PushedHeader } from '@/features/workout/components/common';
import { creditText, mediaCoverage } from '@/features/workout/exerciseMedia';
import { MEDIA_CREDITS } from '@/features/workout/exerciseMediaData';
import { Card, GroupedList, ListRow, Screen, Text, spacing } from '@/ui';

// Static data: computed once per load.
const coverage = mediaCoverage();
const credits = [...MEDIA_CREDITS].sort(
  (a, b) => a.source.localeCompare(b.source) || (a.author ?? '').localeCompare(b.author ?? ''),
);

/**
 * Credits of the exercise pictures and videos (WRK-32): what each source is, and every author and
 * licence the files carry, so the attribution the CC licences ask for is one tap from the library.
 */
export default function ExerciseCreditsScreen() {
  const { t } = useTranslation('workout');

  return (
    <Screen title={t('library.creditsTitle')}>
      <PushedHeader />
      <Card style={{ gap: spacing.md }}>
        <Text variant="subheadline">{t('library.creditsIntro', coverage)}</Text>
        <Text variant="footnote" color="secondary">
          {t('library.creditsOed')}
        </Text>
        <Text variant="footnote" color="secondary">
          {t('library.creditsEverkinetic')}
        </Text>
        <Text variant="footnote" color="secondary">
          {t('library.creditsWger')}
        </Text>
      </Card>
      <GroupedList header={t('library.creditsAuthors')}>
        {credits.map((c) => (
          <ListRow
            key={creditText(c)}
            title={c.author ?? c.source}
            subtitle={c.author ? `${c.source} · ${c.license}` : c.license}
            onPress={() => void Linking.openURL(c.licenseUrl)}
          />
        ))}
      </GroupedList>
    </Screen>
  );
}
