import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useConsents, useExportData, useSetConsent, type ExportOutcome } from '@/features/account/api';
import { Badge, Notice, Section, accountErrorMessage } from '@/features/account/components';
import { consentStates, latestConsent, type ConsentPurpose } from '@/features/account/consents';
import { isMissingBackend } from '@/features/account/errors';
import { formatDate } from '@/features/account/format';
import { Group, ThemedSwitch } from '@/features/appearance/components';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import {
  Button,
  Card,
  FadeIn,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

type StoryAudience = 'friends' | 'onlyMe';

/** Placeholder sizes of the controls that wait for the consents (no jump when they arrive). */
const SWITCH_SKELETON = { width: 51, height: 31 } as const;
const SEGMENTED_SKELETON = { width: 168, height: 36 } as const;

/** Quyền riêng tư – PrivacyData.dc.html (screen 58 · ACC-05, ACC-06, ACC-07). */
export default function PrivacyScreen() {
  const { t } = useTranslation(['account', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const [language] = useLanguage();
  const { user } = useAuth();
  const consents = useConsents();
  const setConsent = useSetConsent();
  const exportData = useExportData();

  const records = consents.data ?? [];
  const states = consentStates(records);
  const latest = latestConsent(records);
  const consentMissing = consents.isError && isMissingBackend(consents.error);
  const canChange = !!user && consents.isSuccess;
  /** First fetch of the consent log (disabled without an account → never loading). */
  const loading = consents.isLoading;
  const health = states.health_data;

  const change = (purpose: ConsentPurpose, granted: boolean) => {
    if (!canChange) return;
    setConsent.mutate(
      { purpose, granted },
      {
        onError: (error) => {
          haptics.error();
          void dialog.notify({ title: isMissingBackend(error) ? t('privacy.consentUnavailable') : t('privacy.saveError') });
        },
      }
    );
  };

  const download = () => {
    if (exportData.isPending) return;
    exportData.mutate(undefined, {
      onSuccess: (outcome: ExportOutcome) => {
        haptics.success();
        if (outcome.result === 'dismissed') return;
        void dialog.notify({
          title: t('privacy.savedTitle'),
          message: t('privacy.savedBody', {
            file: outcome.fileName,
            rows: outcome.rows,
            tables: outcome.tables,
            files: outcome.files,
          }),
        });
      },
      onError: (error) => {
        haptics.error();
        void dialog.notify({ title: accountErrorMessage(error, t) });
      },
    });
  };

  let healthStatus: string;
  if (health.recorded && health.at) {
    healthStatus = health.outdated
      ? t('privacy.healthOutdated')
      : t('privacy.healthRecorded', { date: formatDate(health.at, language), version: health.version ?? '' });
  } else {
    healthStatus = t('privacy.healthMissing');
  }
  const needsHealthConfirm = canChange && (!health.recorded || !health.granted || health.outdated);

  const story: StoryAudience = states.story_sharing.granted ? 'friends' : 'onlyMe';
  const optional: { purpose: ConsentPurpose; title: string; body: string }[] = [
    { purpose: 'ai_quality_research', title: t('privacy.aiQualityTitle'), body: t('privacy.aiQualityBody') },
    { purpose: 'analytics', title: t('privacy.analyticsTitle'), body: t('privacy.analyticsBody') },
  ];

  return (
    <>
      <BackHeader />
      <Screen title={t('privacy.title')}>
        <Text variant="subheadline" color="secondary">
          {t('privacy.tagline')}
        </Text>
        {!user ? <Notice text={t('previewNote')} symbol="person.crop.circle.fill" /> : null}
        {consentMissing ? <Notice text={t('privacy.consentUnavailable')} /> : null}

        {/* Consents (ACC-07) */}
        <Section
          title={t('privacy.consentHeader')}
          noteLoading={loading}
          note={latest ? t('privacy.lastConsent', { date: formatDate(latest.created_at, language), version: latest.policy_version }) : undefined}>
          <Group>
            <View style={styles.consent}>
              <View style={styles.consentHead}>
                <Text variant="body" weight="600" style={styles.flex}>
                  {t('privacy.healthTitle')}
                </Text>
                <Badge label={t('privacy.required')} />
              </View>
              <Text variant="footnote" color="secondary">
                {t('privacy.healthBody')}
              </Text>
              {user && loading ? (
                <SkeletonGroup>
                  <SkeletonText variant="footnote" width="55%" />
                </SkeletonGroup>
              ) : user ? (
                <FadeIn>
                  <Text variant="footnote" color={health.recorded && !health.outdated ? 'label' : 'secondary'} weight="600">
                    {healthStatus}
                  </Text>
                </FadeIn>
              ) : null}
              {needsHealthConfirm ? (
                <Button
                  title={t('privacy.healthConfirm')}
                  variant="tinted"
                  size="small"
                  loading={setConsent.isPending && setConsent.variables?.purpose === 'health_data'}
                  onPress={() => change('health_data', true)}
                />
              ) : null}
              <Text variant="footnote" color="secondary">
                {t('privacy.healthWithdraw')}
              </Text>
            </View>
            {optional.map(({ purpose, title, body }) => (
              <View key={purpose} style={styles.toggleRow}>
                <View style={styles.flex}>
                  <Text variant="body">{title}</Text>
                  <Text variant="footnote" color="secondary">
                    {body}
                  </Text>
                </View>
                {loading ? (
                  <Skeleton {...SWITCH_SKELETON} radius={radii.pill} />
                ) : (
                  <FadeIn>
                    <ThemedSwitch
                      // Agreed to an older text: ask again.
                      value={states[purpose].granted && !states[purpose].outdated}
                      disabled={!canChange}
                      accessibilityLabel={title}
                      onValueChange={(v) => change(purpose, v)}
                    />
                  </FadeIn>
                )}
              </View>
            ))}
          </Group>
        </Section>

        {/* Who sees what */}
        <Section
          title={t('privacy.whoSeesHeader')}
          noteLoading={loading}
          note={story === 'friends' ? t('privacy.storyFriendsNote') : t('privacy.storyOnlyMeNote')}>
          <Card style={styles.story}>
            <Text variant="body" style={styles.flex}>
              {t('privacy.story')}
            </Text>
            {loading ? (
              <SkeletonGroup>
                <Skeleton {...SEGMENTED_SKELETON} radius={10} />
              </SkeletonGroup>
            ) : (
              <FadeIn>
                <SegmentedControl<StoryAudience>
                  accessibilityLabel={t('privacy.story')}
                  value={story}
                  onChange={(v) => change('story_sharing', v === 'friends')}
                  options={[
                    { value: 'friends', label: t('privacy.storyFriends') },
                    { value: 'onlyMe', label: t('privacy.storyOnlyMe') },
                  ]}
                />
              </FadeIn>
            )}
          </Card>
        </Section>
        <Text variant="footnote" color="secondary" style={styles.note}>
          {t('privacy.visibility')}
        </Text>

        {/* Download my data (ACC-05) */}
        <Section title={t('privacy.downloadHeader')}>
          <Card style={styles.download}>
            <Text variant="subheadline" color="secondary">
              {t('privacy.downloadBody')}
            </Text>
            <Button
              title={exportData.isPending ? t('privacy.preparing') : t('privacy.download')}
              variant="tinted"
              size="medium"
              symbol="square.and.arrow.down"
              loading={exportData.isPending}
              disabled={!user}
              accessibilityLabel={t('privacy.downloadA11y')}
              onPress={download}
            />
          </Card>
        </Section>

        {/* Delete account (ACC-06) */}
        <GroupedList header={t('privacy.deleteHeader')}>
          <ListRow
            icon="trash.fill"
            iconColor={colors.icon.red}
            title={t('privacy.deleteRow')}
            subtitle={t('privacy.deleteRowDetail')}
            destructive
            disabled={!user}
            onPress={() => router.push('/settings/delete-account')}
          />
        </GroupedList>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 3 },
  consent: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  consentHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  story: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md },
  note: { paddingHorizontal: spacing.lg },
  download: { gap: spacing.md, alignItems: 'flex-start' },
});
