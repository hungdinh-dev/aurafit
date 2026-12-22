import { coach } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { CAPTURE_BUTTON_CLEARANCE } from '@/features/capture/CaptureButton';
import { useFriends } from '@/features/friends/api';
import { useCoachState, useDisplayName, useHardStats, useWeeklyBoss } from '@/features/progress/api';
import { todayLocal, useCanSync } from '@/features/workout/api';
import { PreviewNote } from '@/features/workout/components/common';
import { formatNumber } from '@/features/workout/format';
import { useLanguage } from '@/i18n';
import {
  Card,
  FadeIn,
  GlassButton,
  GroupedList,
  ListRow,
  ProgressBar,
  ProgressRing,
  Screen,
  Skeleton,
  SkeletonCard,
  SkeletonText,
  Text,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

const RING_SIZE = 84;

/** Routes owned by other modules (typed loosely so this tab compiles before they exist). */
const ROUTES = {
  settings: '/settings' as Href,
  tasks: '/tasks' as Href,
  health: '/health/log' as Href,
  cardio: '/health/cardio' as Href,
  supplements: '/health/supplements' as Href,
  quests: '/coach/quests' as Href,
  tools: '/tools' as Href,
  help: '/help' as Href,
};

/** Tôi – Profile mockup: level / XP / Aura, 30-day stats, weekly boss, links. */
export default function MeScreen() {
  const { t } = useTranslation(['progress', 'common', 'tools', 'help', 'health', 'plan', 'body']);
  const { colors } = useTheme();
  const [language] = useLanguage();
  const canSync = useCanSync();
  const today = todayLocal();
  const state = useCoachState();
  const stats = useHardStats();
  const boss = useWeeklyBoss(today);
  const name = useDisplayName();
  const friends = useFriends();

  const xp = Number(state.data?.xp ?? 0);
  const lp = coach.levelProgress(xp);
  const aura = Number(state.data?.aura_score ?? 0);
  const tier = (state.data?.aura_tier ?? coach.auraTierFor(aura)) as coach.AuraTier;
  const tierIndex = coach.AURA_TIER_ORDER.indexOf(tier);
  const nextTier = [...coach.AURA_TIERS].sort((a, b) => a.min - b.min).find((x) => x.min > aura);
  const friendCount = friends.data?.friends.length ?? 0;
  // Aura tier colours (Profile mockup): theme tokens, readable as `metric` text in both themes.
  const tierColors: Readonly<Record<coach.AuraTier, string>> = colors.aura;

  // First load only (false for disabled queries – the signed-out preview keeps its defaults).
  const profileLoading = state.isLoading || name.isLoading;

  const links: {
    key: string;
    title: string;
    icon: SFSymbol;
    color: string;
    value?: string;
    /** Value still on first load: a pulsing bar in its place. */
    valueLoading?: boolean;
    href: Href;
  }[] = [
    { key: 'progress', title: t('me.links.progress'), icon: 'chart.xyaxis.line', color: colors.icon.mint, href: '/progress' },
    { key: 'plan', title: t('plan:entry'), icon: 'chart.line.uptrend.xyaxis', color: colors.icon.indigo, href: '/plan' as Href },
    { key: 'body', title: t('body:entry.row'), icon: 'figure.arms.open', color: colors.icon.teal, href: '/progress/body' as Href },
    {
      key: 'friends',
      title: t('me.links.friends'),
      icon: 'person.2.fill',
      color: colors.icon.pink,
      value: canSync ? t('me.friendsValue', { count: friendCount }) : undefined,
      valueLoading: friends.isLoading,
      href: '/friends',
    },
    { key: 'quests', title: t('me.links.quests'), icon: 'checklist', color: colors.icon.orange, href: ROUTES.quests },
    { key: 'tasks', title: t('me.links.tasks'), icon: 'leaf.fill', color: colors.icon.green, href: ROUTES.tasks },
    { key: 'health', title: t('me.links.health'), icon: 'heart.text.square.fill', color: colors.icon.red, href: ROUTES.health },
    { key: 'cardio', title: t('health:entry.cardio'), icon: 'bolt.heart.fill', color: colors.icon.pink, href: ROUTES.cardio },
    {
      key: 'supplements',
      title: t('health:entry.supplements'),
      icon: 'checkmark.seal.fill',
      color: colors.icon.green,
      href: ROUTES.supplements,
    },
    { key: 'tools', title: t('tools:entry.title'), icon: 'plus.forwardslash.minus', color: colors.icon.blue, href: ROUTES.tools },
  ];

  return (
    <Screen
      title={t('me.title')}
      bottomInset={CAPTURE_BUTTON_CLEARANCE}
      headerRight={
        <GlassButton
          symbol="gearshape.fill"
          accessibilityLabel={t('me.links.settings')}
          onPress={() => router.push(ROUTES.settings)}
        />
      }>
      {!canSync ? <PreviewNote text={t('me.preview')} /> : null}

      {profileLoading ? (
        <SkeletonCard style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
          <Skeleton width={RING_SIZE} height={RING_SIZE} radius={radii.pill} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <SkeletonText variant="title" width="60%" />
            <SkeletonText variant="footnote" width="50%" />
            <SkeletonText variant="footnote" width="42%" />
          </View>
        </SkeletonCard>
      ) : (
        <FadeIn>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
            <ProgressRing
              progress={lp.xpForNextLevel ? lp.xpIntoLevel / lp.xpForNextLevel : 0}
              size={RING_SIZE}
              strokeWidth={8}
              color={tierColors[tier]}
              accessibilityLabel={t('me.xp', {
                xp: formatNumber(lp.xpIntoLevel, language, 0),
                next: formatNumber(lp.xpForNextLevel, language, 0),
              })}>
              <Text variant="headline">{t('me.level', { level: state.data?.level ?? lp.level })}</Text>
            </ProgressRing>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text variant="title" numberOfLines={1}>
                {name.data ?? t('me.guest')}
              </Text>
              <Text variant="footnote" color="secondary">
                {t('me.xp', {
                  xp: formatNumber(lp.xpIntoLevel, language, 0),
                  next: formatNumber(lp.xpForNextLevel, language, 0),
                })}
              </Text>
              <Text variant="footnote" color="secondary">
                {t('me.streak', { count: state.data?.streak ?? 0 })} · {t('me.shields', { count: state.data?.shields ?? 0 })}
              </Text>
            </View>
          </Card>
        </FadeIn>
      )}

      {/* Aura: the title and tier names stay; the score, tier bars and next-tier line pulse. */}
      {state.isLoading ? (
        <SkeletonCard style={{ gap: spacing.md }}>
          <View className="flex-row items-center justify-between">
            <Text variant="headline">{t('me.aura')}</Text>
            <SkeletonText variant="metric" width={56} />
          </View>
          <View className="flex-row" style={{ gap: spacing.xs }}>
            {coach.AURA_TIER_ORDER.map((tr) => (
              <View key={tr} style={{ flex: 1, gap: spacing.xs }}>
                <Skeleton height={6} radius={3} />
                <Text variant="caption" color="tertiary" numberOfLines={1}>
                  {t(`me.tier.${tr}`)}
                </Text>
              </View>
            ))}
          </View>
          <SkeletonText variant="footnote" width="70%" />
        </SkeletonCard>
      ) : (
        <FadeIn>
          <Card style={{ gap: spacing.md }}>
            <View className="flex-row items-center justify-between">
              <Text variant="headline">{t('me.aura')}</Text>
              <Text variant="metric" color={tierColors[tier]}>
                {formatNumber(aura, language, 0)}
              </Text>
            </View>
            <View className="flex-row" style={{ gap: spacing.xs }}>
              {coach.AURA_TIER_ORDER.map((tr, i) => (
                <View key={tr} style={{ flex: 1, gap: spacing.xs }}>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: tierColors[tr], opacity: i <= tierIndex ? 1 : 0.25 }} />
                  <Text variant="caption" color={tr === tier ? 'label' : 'tertiary'} numberOfLines={1}>
                    {t(`me.tier.${tr}`)}
                  </Text>
                </View>
              ))}
            </View>
            <Text variant="footnote" color="secondary">
              {nextTier
                ? t('me.toNextTier', { points: formatNumber(nextTier.min - aura, language, 0), tier: t(`me.tier.${nextTier.tier}`) })
                : t('me.topTier')}
            </Text>
          </Card>
        </FadeIn>
      )}

      {/* Stats: the title and stat names stay; values and bars pulse. "No stats" only after loading. */}
      {stats.isLoading ? (
        <SkeletonCard style={{ gap: spacing.md }}>
          <Text variant="headline">{t('me.stats')}</Text>
          {coach.STAT_CODES.map((code) => (
            <View key={code} style={{ gap: spacing.xs }}>
              <View className="flex-row justify-between">
                <Text variant="footnote">{t(`me.stat.${code}`)}</Text>
                <SkeletonText variant="footnote" width={24} />
              </View>
              <Skeleton height={4} radius={2} />
            </View>
          ))}
        </SkeletonCard>
      ) : (
        <FadeIn>
          <Card style={{ gap: spacing.md }}>
            <Text variant="headline">{t('me.stats')}</Text>
            {stats.data && Object.keys(stats.data).length ? (
              coach.STAT_CODES.map((code) => {
                const v = stats.data?.[code];
                return (
                  <View key={code} style={{ gap: spacing.xs }}>
                    <View className="flex-row justify-between">
                      <Text variant="footnote">{t(`me.stat.${code}`)}</Text>
                      <Text variant="footnote" weight="600">
                        {v === undefined ? '—' : formatNumber(v, language, 0)}
                      </Text>
                    </View>
                    <ProgressBar
                      progress={(v ?? 0) / 100}
                      color={colors.tint}
                      accessibilityLabel={t('me.statA11y', { name: t(`me.stat.${code}`), value: Math.round(v ?? 0) })}
                    />
                  </View>
                );
              })
            ) : (
              <Text variant="footnote" color="secondary">
                {t('me.noStats')}
              </Text>
            )}
          </Card>
        </FadeIn>
      )}

      {boss.isLoading ? (
        <SkeletonCard style={{ gap: spacing.sm }}>
          <View className="flex-row items-center justify-between">
            <SkeletonText variant="headline" width="55%" />
            <SkeletonText variant="metric" width={48} />
          </View>
          <Skeleton height={4} radius={2} />
          <SkeletonText variant="footnote" width="70%" />
        </SkeletonCard>
      ) : (
        <FadeIn>
          <Card style={{ gap: spacing.sm }}>
            {boss.data ? (
              <>
                <View className="flex-row items-center justify-between">
                  <Text variant="headline" style={{ flex: 1 }}>
                    {t('me.boss', {
                      name: t(`me.bossName.${boss.data.bossCode}` as 'me.bossName.sloth', { defaultValue: boss.data.bossCode }),
                    })}
                  </Text>
                  <Text variant="metric">
                    {boss.data.hits}/{boss.data.hitsRequired}
                  </Text>
                </View>
                <ProgressBar
                  progress={boss.data.hitsRequired ? boss.data.hits / boss.data.hitsRequired : 0}
                  color={colors.destructive}
                  accessibilityLabel={`${boss.data.hits}/${boss.data.hitsRequired}`}
                />
                <Text variant="footnote" color="secondary">
                  {boss.data.won ? t('me.bossWon') : t('me.bossHint')}
                </Text>
              </>
            ) : (
              <Text variant="footnote" color="secondary">
                {t('me.noBoss')}
              </Text>
            )}
          </Card>
        </FadeIn>
      )}

      {/* A value still loading pulses in `trailing`, so the chevron is kept explicitly. */}
      <GroupedList>
        {links.map((l) => (
          <ListRow
            key={l.key}
            icon={l.icon}
            iconColor={l.color}
            title={l.title}
            value={l.valueLoading ? undefined : l.value}
            trailing={l.valueLoading ? <SkeletonText variant="subheadline" width={72} /> : undefined}
            chevron
            onPress={() => router.push(l.href)}
          />
        ))}
      </GroupedList>

      <GroupedList>
        <ListRow
          icon="gearshape.fill"
          iconColor={colors.icon.gray}
          title={t('me.links.settings')}
          onPress={() => router.push(ROUTES.settings)}
        />
        <ListRow
          icon="questionmark.circle.fill"
          iconColor={colors.icon.teal}
          title={t('help:entry.title')}
          onPress={() => router.push(ROUTES.help)}
        />
      </GroupedList>
    </Screen>
  );
}
