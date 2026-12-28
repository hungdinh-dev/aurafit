import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import {
  useAccountUser,
  useLinkGoogle,
  useMySessions,
  useRequestEmailChange,
  useSignOutOtherDevices,
  useUnlinkIdentity,
  useUpdateDisplayName,
} from '@/features/account/api';
import { Badge, Notice, Section, accountErrorMessage, useAccountFormat } from '@/features/account/components';
import { formatDate } from '@/features/account/format';
import { securityChecks, securityLevel } from '@/features/account/security';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { useMyProfile } from '@/features/profile/api';
import { EMAIL_CODE_SIGN_IN, useAuth, useGoogleAvailable, useSignOut } from '@/lib/auth';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import {
  Button,
  Card,
  FadeIn,
  GroupedList,
  ListRow,
  ProgressBar,
  Screen,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  SymbolIcon,
  Text,
  TextField,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const AVATAR = 60;

/** "Thu Hà" → "TH", "ha@x.com" → "H". */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = (words.length > 1 ? [words[0]!, words.at(-1)!] : words).map((w) => w[0] ?? '');
  return letters.join('').toLocaleUpperCase() || '?';
}

/** Tài khoản & bảo mật – Account.dc.html (screen 55 · ACC-01). */
export default function AccountScreen() {
  const { t } = useTranslation(['account', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const fmt = useAccountFormat();
  const { user: sessionUser } = useAuth();
  const accountUser = useAccountUser();
  const user = accountUser.data ?? sessionUser;
  const profile = useMyProfile();
  const sessions = useMySessions();
  const googleAvailable = useGoogleAvailable();
  const linkGoogle = useLinkGoogle();
  const unlink = useUnlinkIdentity();
  const updateName = useUpdateDisplayName();
  const changeEmail = useRequestEmailChange();
  const signOut = useSignOut();
  const signOutOthers = useSignOutOtherDevices();

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');

  const signedIn = !!user;
  const email = user?.email ?? null;
  const identities = user?.identities ?? [];
  const google = identities.find((i) => i.provider === 'google');
  const googleEmail = typeof google?.identity_data?.email === 'string' ? google.identity_data.email : null;
  const methodCount = (EMAIL_CODE_SIGN_IN && email ? 1 : 0) + (google ? 1 : 0);
  const checks = securityChecks({
    emailVerified: !!user?.email_confirmed_at,
    methodCount,
    methodsOffered: EMAIL_CODE_SIGN_IN ? 2 : 1,
    passkey: false,
    twoFactor: false,
  });
  const level = securityLevel(checks);
  const levelValue = t('security.levelValue', {
    score: level.score,
    max: level.max,
    level: t(`security.levels.${level.level}`),
  });

  const savedName = profile.data?.display_name ?? '';
  const nameValue = nameDraft ?? savedName;
  const nameDirty = nameDraft !== null && nameDraft.trim() !== savedName;
  useUnsavedChangesGuard(nameDirty || (emailOpen && newEmail.trim().length > 0));
  const shownName = savedName || (email ? email.split('@')[0]! : t('title'));
  const username = profile.data?.username ? `@${profile.data.username}` : null;
  /** First profile fetch (`isLoading`: a disabled query – preview without an account – never loads). */
  const profileLoading = profile.isLoading;

  const fail = (error: unknown) => {
    haptics.error();
    void dialog.notify({ title: accountErrorMessage(error, t) });
  };

  const saveName = () => {
    if (!nameDirty || updateName.isPending) return;
    updateName.mutate(nameValue, {
      onSuccess: () => {
        setNameDraft(null);
        haptics.success();
      },
      onError: fail,
    });
  };

  const sendEmailChange = () => {
    if (changeEmail.isPending) return;
    const target = newEmail.trim();
    changeEmail.mutate(target, {
      onSuccess: () => {
        haptics.success();
        setEmailOpen(false);
        setNewEmail('');
        void dialog.notify({ title: t('email.sentTitle'), message: t('email.sentBody', { email: target }) });
      },
      onError: fail,
    });
  };

  const onLinkGoogle = () =>
    linkGoogle.mutate(undefined, {
      onSuccess: (result) => {
        if (result === 'success') {
          haptics.success();
          void dialog.notify({ title: t('methods.linkedTitle') });
        }
      },
      onError: fail,
    });

  const onUnlinkGoogle = async () => {
    if (!google) return;
    const ok = await dialog.confirm({
      title: t('methods.unlinkTitle'),
      message: t('methods.unlinkBody', { email: email ?? '' }),
      confirmLabel: t('methods.unlink'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (ok) unlink.mutate(google, { onSuccess: () => haptics.success(), onError: fail });
  };

  const confirmSignOutOthers = async () => {
    const ok = await dialog.confirm({
      title: t('signOut.othersTitle'),
      message: t('signOut.othersBody'),
      confirmLabel: t('signOut.confirm'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    signOutOthers.mutate(undefined, {
      onSuccess: () => {
        haptics.success();
        void dialog.notify({ title: t('signOut.othersDone') });
      },
      onError: fail,
    });
  };

  const confirmSignOut = async (scope: 'local' | 'global') => {
    const ok = await dialog.confirm({
      title: scope === 'local' ? t('signOut.thisDeviceTitle') : t('signOut.everywhereTitle'),
      message: scope === 'local' ? t('signOut.thisDeviceBody') : t('signOut.everywhereBody'),
      confirmLabel: t('signOut.confirm'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    // Signing out changes the auth state; the root layout routes to the welcome screen.
    if (ok) signOut.mutate(scope, { onError: fail });
  };

  let googleTrailing: React.ReactNode = null;
  // With Google as the only way in, unlinking it would lock the account out.
  if (EMAIL_CODE_SIGN_IN && google && identities.length >= 2) {
    googleTrailing = (
      <Button
        title={t('methods.unlink')}
        variant="gray"
        size="small"
        loading={unlink.isPending}
        accessibilityLabel={t('methods.unlinkA11y', { email: googleEmail ?? '' })}
        onPress={() => void onUnlinkGoogle()}
      />
    );
  } else if (google) {
    googleTrailing = <Badge label={t('methods.linked')} tone="accent" />;
  } else if (signedIn && googleAvailable) {
    googleTrailing = (
      <Button
        title={t('methods.link')}
        variant="tinted"
        size="small"
        loading={linkGoogle.isPending}
        accessibilityLabel={t('methods.linkA11y')}
        onPress={onLinkGoogle}
      />
    );
  }

  return (
    <>
      <BackHeader />
      <Screen title={t('title')}>
        {!signedIn ? <Notice text={t('previewNote')} symbol="person.crop.circle.fill" /> : null}

        {/* Profile header – name / username / initials come from the profile; the email is known at once. */}
        <Card style={styles.profile}>
          {profileLoading ? (
            <Skeleton width={AVATAR} height={AVATAR} radius={radii.pill} />
          ) : (
            <FadeIn
              style={[styles.avatar, { backgroundColor: colors.tintSoft }]}
              accessible
              accessibilityRole="image"
              accessibilityLabel={t('profile.avatarA11y', { name: shownName })}>
              <Text variant="title" color="tint" weight="700">
                {initialsOf(shownName)}
              </Text>
            </FadeIn>
          )}
          <View style={styles.profileText}>
            {profileLoading ? (
              <SkeletonGroup style={styles.nameBlock}>
                <SkeletonText variant="headline" width="55%" />
                <SkeletonText variant="footnote" width="35%" />
              </SkeletonGroup>
            ) : (
              <FadeIn style={styles.nameBlock}>
                <Text variant="headline" numberOfLines={1}>
                  {shownName}
                </Text>
                {username ? (
                  <Text variant="footnote" color="secondary" numberOfLines={1}>
                    {username}
                  </Text>
                ) : null}
              </FadeIn>
            )}
            {email ? (
              <View style={styles.emailLine}>
                <Text variant="footnote" color="secondary" numberOfLines={1} style={styles.shrink}>
                  {email}
                </Text>
                <Badge
                  label={user?.email_confirmed_at ? t('profile.verified') : t('profile.unverified')}
                  tone={user?.email_confirmed_at ? 'accent' : 'neutral'}
                  symbol={user?.email_confirmed_at ? 'checkmark.seal.fill' : undefined}
                />
              </View>
            ) : null}
          </View>
        </Card>

        {/* Display name */}
        <Section title={t('profile.displayName')}>
          {profileLoading ? (
            // Same size as the TextField below (52-pt field + help line).
            <SkeletonGroup style={styles.field}>
              <Skeleton height={52} radius={radii.field} />
              <Text variant="footnote" color="secondary" style={styles.fieldHelp}>
                {t('profile.displayNameHelp')}
              </Text>
            </SkeletonGroup>
          ) : (
            <FadeIn>
              <TextField
                value={nameValue}
                onChangeText={setNameDraft}
                placeholder={t('profile.displayNamePlaceholder')}
                accessibilityLabel={t('profile.displayName')}
                message={t('profile.displayNameHelp')}
                maxLength={60}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="nickname"
                returnKeyType="done"
                editable={signedIn}
                onSubmitEditing={saveName}
              />
            </FadeIn>
          )}
          {nameDirty ? (
            <Button
              title={t('profile.saveName')}
              variant="tinted"
              size="medium"
              loading={updateName.isPending}
              onPress={saveName}
            />
          ) : null}
        </Section>

        {/* Email: changing it needs a confirmation email, off together with the email codes. */}
        {EMAIL_CODE_SIGN_IN ? (
          <>
            <GroupedList
              header={t('email.label')}
              footer={user?.new_email ? t('email.pending', { email: user.new_email }) : undefined}>
              <ListRow
                icon="envelope.fill"
                iconColor={colors.icon.blue}
                title={t('email.change')}
                subtitle={email ?? undefined}
                chevron={false}
                trailing={
                  <SymbolIcon name={emailOpen ? 'chevron.up' : 'chevron.down'} size={13} color="tertiary" weight="semibold" />
                }
                disabled={!signedIn}
                accessibilityHint={t('email.help')}
                onPress={() => setEmailOpen((open) => !open)}
              />
            </GroupedList>
            {emailOpen ? (
              <View style={styles.form}>
                <TextField
                  label={t('email.newEmail')}
                  value={newEmail}
                  onChangeText={setNewEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  inputMode="email"
                  returnKeyType="send"
                  onSubmitEditing={sendEmailChange}
                  message={t('email.help')}
                />
                <Button
                  title={t('email.send')}
                  size="medium"
                  variant="filled"
                  loading={changeEmail.isPending}
                  disabled={newEmail.trim().length < 3}
                  onPress={sendEmailChange}
                />
              </View>
            ) : null}
          </>
        ) : null}

        {/* Sign-in methods */}
        <GroupedList header={t('methods.header')} footer={EMAIL_CODE_SIGN_IN ? t('methods.footer') : t('methods.footerGoogleOnly')}>
          <ListRow
            icon="g.circle.fill"
            iconColor={colors.icon.blue}
            title={t('methods.google')}
            subtitle={google ? (googleEmail ?? t('methods.linked')) : t('methods.googleNotLinked')}
            trailing={googleTrailing}
          />
          {EMAIL_CODE_SIGN_IN ? (
            <ListRow
              icon="envelope.fill"
              iconColor={colors.icon.indigo}
              title={t('methods.emailCode')}
              subtitle={t('methods.emailCodeDetail')}
              value={email ? t('methods.on') : undefined}
            />
          ) : null}
          <ListRow
            icon="key.fill"
            iconColor={colors.icon.gray}
            title={t('methods.passkey')}
            subtitle={t('methods.passkeyDetail')}
            value={t('methods.comingSoon')}
          />
        </GroupedList>

        {/* Security */}
        <Section title={t('security.header')}>
          <Card style={styles.level}>
            <View style={styles.levelHead}>
              <Text variant="headline" style={styles.shrink}>
                {t('security.level')}
              </Text>
              <Text variant="subheadline" color="secondary">
                {levelValue}
              </Text>
            </View>
            <ProgressBar progress={level.score / level.max} accessibilityLabel={`${t('security.level')}: ${levelValue}`} />
            {checks.map((check) => {
              const item = t(`security.checks.${check.key}`);
              return (
                <View
                  key={check.key}
                  style={styles.check}
                  accessible
                  accessibilityLabel={check.done ? t('security.checkDone', { item }) : t('security.checkTodo', { item })}>
                  <SymbolIcon
                    name={check.done ? 'checkmark.circle.fill' : 'circle'}
                    size={18}
                    color={check.done ? 'tint' : 'tertiary'}
                  />
                  <Text variant="footnote" color={check.done ? 'label' : 'secondary'} style={styles.shrink}>
                    {item}
                  </Text>
                </View>
              );
            })}
          </Card>
          <GroupedList>
            <ListRow
              icon="laptopcomputer.and.iphone"
              iconColor={colors.icon.teal}
              title={t('security.sessions')}
              value={sessions.data ? t('security.sessionsValue', { count: sessions.data.length }) : undefined}
              trailing={sessions.isLoading ? <SkeletonText variant="subheadline" width={56} /> : undefined}
              chevron
              disabled={!signedIn}
              onPress={() => router.push('/settings/sessions')}
            />
            <ListRow
              icon="clock.arrow.circlepath"
              iconColor={colors.icon.orange}
              title={t('security.history')}
              disabled={!signedIn}
              onPress={() => router.push({ pathname: '/settings/sessions', params: { tab: 'history' } })}
            />
            <ListRow
              icon="hand.raised.fill"
              iconColor={colors.icon.indigo}
              title={t('security.privacy')}
              subtitle={t('security.privacyDetail')}
              onPress={() => router.push('/settings/privacy')}
            />
          </GroupedList>
        </Section>

        {/* Sign out */}
        <GroupedList header={t('signOut.header')} footer={t('signOut.footer')}>
          <ListRow
            title={t('signOut.others')}
            disabled={!signedIn || signOutOthers.isPending}
            trailing={signOutOthers.isPending ? <ActivityIndicator color={colors.secondaryLabel} /> : undefined}
            onPress={() => void confirmSignOutOthers()}
          />
          <ListRow
            title={t('signOut.everywhere')}
            destructive
            disabled={!signedIn || signOut.isPending}
            onPress={() => void confirmSignOut('global')}
          />
          <ListRow
            icon="rectangle.portrait.and.arrow.right"
            iconColor={colors.icon.red}
            title={t('signOut.thisDevice')}
            destructive
            disabled={signOut.isPending}
            onPress={() => void confirmSignOut('local')}
          />
        </GroupedList>

        {user ? (
          <Text variant="footnote" color="secondary" align="center">
            {t('footer', { date: formatDate(user.created_at, fmt.language), id: user.id.slice(-4) })}
          </Text>
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileText: { flex: 1, gap: 2 },
  nameBlock: { gap: 2 },
  field: { gap: 6 },
  fieldHelp: { paddingHorizontal: spacing.xs },
  emailLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 },
  shrink: { flexShrink: 1 },
  form: { gap: spacing.md },
  level: { gap: spacing.md },
  levelHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
