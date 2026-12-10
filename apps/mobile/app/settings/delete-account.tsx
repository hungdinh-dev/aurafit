import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { DELETION_GRACE_DAYS, useExportData, useRequestAccountDeletion, type ScheduledDeletion } from '@/features/account/api';
import { Notice, Section, accountErrorMessage } from '@/features/account/components';
import { formatDate } from '@/features/account/format';
import { deleteConfirmWord, matchesDeleteConfirmation } from '@/features/account/security';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { useLanguage } from '@/i18n';
import { signOut, useAuth } from '@/lib/auth';
import {
  Button,
  Card,
  FadeIn,
  SymbolIcon,
  Text,
  TextField,
  Screen,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

const LOSSES: { key: 'meals' | 'health' | 'progress' | 'friends'; symbol: SFSymbol }[] = [
  { key: 'meals', symbol: 'fork.knife' },
  { key: 'health', symbol: 'scalemass.fill' },
  { key: 'progress', symbol: 'flame.fill' },
  { key: 'friends', symbol: 'person.2.fill' },
];

/** Signs this device out; the server already ended every session. Errors don't matter here. */
const leave = () => signOut('local').catch(() => undefined);

/** Xoá tài khoản – PrivacyData.dc.html delete sheet (screen 58 · ACC-06), as a pushed screen. */
export default function DeleteAccountScreen() {
  const { t } = useTranslation(['account', 'common']);
  const { colors } = useTheme();
  const [language] = useLanguage();
  const { user } = useAuth();
  const exportData = useExportData();
  const request = useRequestAccountDeletion();
  const [typed, setTyped] = useState('');
  const [scheduled, setScheduled] = useState<ScheduledDeletion | null>(null);

  // Leaving the "scheduled" screen in any way also signs this device out.
  const scheduledRef = useRef(false);
  useEffect(
    () => () => {
      if (scheduledRef.current) void leave();
    },
    []
  );

  const word = deleteConfirmWord(language);
  const confirmed = matchesDeleteConfirmation(typed, language);
  // Fixed when the screen opens (the date shown before confirming).
  const [graceEnd] = useState(() => new Date(Date.now() + DELETION_GRACE_DAYS * 86_400_000));

  const fail = (error: unknown) => {
    haptics.error();
    void dialog.notify({ title: accountErrorMessage(error, t) });
  };

  const submit = () => {
    if (!confirmed || request.isPending || !user) return;
    request.mutate(undefined, {
      onSuccess: (result) => {
        haptics.warning();
        scheduledRef.current = true;
        setScheduled(result);
      },
      onError: fail,
    });
  };

  const downloadFirst = () =>
    exportData.mutate(undefined, {
      onSuccess: (outcome) => {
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
      onError: fail,
    });

  if (scheduled) {
    return (
      <>
        <BackHeader />
        <Screen title={t('delete.doneTitle')}>
          {/* Arrives after the request: fade in instead of popping. */}
          <FadeIn style={styles.doneBody}>
            <Card style={styles.done}>
              <View style={[styles.doneIcon, { backgroundColor: colors.destructiveSoft }]}>
                <SymbolIcon name="trash.fill" size={28} color="destructive" />
              </View>
              <Text variant="body" align="center" accessibilityRole="alert">
                {t('delete.doneBody', { date: formatDate(scheduled.scheduled_for, language) })}
              </Text>
              <Text variant="subheadline" color="secondary" align="center">
                {t('delete.doneRestore')}
              </Text>
            </Card>
            <Button
              title={t('delete.toWelcome')}
              size="large"
              block
              onPress={() => {
                scheduledRef.current = false;
                void leave();
              }}
            />
          </FadeIn>
        </Screen>
      </>
    );
  }

  return (
    <>
      <BackHeader />
      <Screen title={t('delete.title')}>
        {!user ? <Notice text={t('previewNote')} symbol="person.crop.circle.fill" /> : null}

        <Section title={t('delete.intro')}>
          <Card style={styles.losses}>
            {LOSSES.map(({ key, symbol }) => (
              <View key={key} style={styles.loss}>
                <SymbolIcon name={symbol} size={18} color="destructive" />
                <Text variant="subheadline" style={styles.flex}>
                  {t(`delete.losses.${key}`)}
                </Text>
              </View>
            ))}
          </Card>
        </Section>

        <View style={[styles.grace, { backgroundColor: colors.warningSoft }]}>
          <SymbolIcon name="clock.arrow.circlepath" size={18} color="label" />
          <View style={styles.flex}>
            <Text variant="subheadline">{t('delete.grace', { date: formatDate(graceEnd, language) })}</Text>
            <Text variant="footnote" color="label">
              {t('delete.signOutNote')}
            </Text>
          </View>
        </View>

        <Button
          title={exportData.isPending ? t('privacy.preparing') : t('delete.exportFirst')}
          variant="gray"
          size="medium"
          block
          symbol="square.and.arrow.down"
          loading={exportData.isPending}
          disabled={!user}
          onPress={downloadFirst}
        />

        <TextField
          label={t('delete.typeToConfirm', { word })}
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          returnKeyType="done"
          editable={!!user}
          onSubmitEditing={submit}
        />

        <Button
          title={t('delete.confirm')}
          variant="filled"
          destructive
          size="large"
          block
          loading={request.isPending}
          disabled={!confirmed || !user}
          onPress={submit}
        />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  losses: { gap: spacing.md },
  loss: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grace: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.inner,
  },
  /** Same gap as the Screen's children. */
  doneBody: { gap: 20 },
  done: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  doneIcon: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
