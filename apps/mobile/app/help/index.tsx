import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import {
  FEEDBACK_BODY_MAX,
  FEEDBACK_DISH_MAX,
  FEEDBACK_KINDS,
  classifyFeedbackError,
  isFeedbackKind,
  useSendFeedback,
  type FeedbackKind,
} from '@/features/help/api';
import { appInfo } from '@/features/help/appInfo';
import { LEGAL_DOCS, LEGAL_URLS, SUPPORT_EMAIL, type LegalDoc } from '@/features/help/config';
import { canCopyText, copyText } from '@/features/help/copyText';
import { FAQ_IDS, searchFaq, type FaqEntry } from '@/features/help/faq';
import { Note } from '@/features/tools/components';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useFocusRing } from '@/ui/glass';
import {
  Button,
  Card,
  Chip,
  FadeIn,
  GroupedList,
  ListRow,
  Screen,
  SymbolIcon,
  Text,
  TextField,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

const LEGAL_ICONS: Readonly<Record<LegalDoc, SFSymbol>> = {
  terms: 'doc.text.fill',
  privacy: 'hand.raised.fill',
  licenses: 'books.vertical.fill',
};

/**
 * Trợ giúp – Help mockup (screen 60 · HLP-01): searchable FAQ, feedback form (idea / bug / wrong
 * nutrition) sent to `public.feedback` with app version + platform + language, "Báo lỗi" shortcut,
 * version, legal links and the medical disclaimer. Until the feedback table exists the form keeps
 * the text and offers copy / share instead.
 */
export default function HelpScreen() {
  const { t } = useTranslation(['help', 'common']);
  const { colors } = useTheme();
  const { user } = useAuth();
  const [language] = useLanguage();
  const params = useLocalSearchParams<{ kind?: string; dish?: string }>();
  const info = appInfo();
  const send = useSendFeedback();
  useDocumentTitle(`${t('docTitle')} · ${t('common:appName')}`);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [kind, setKind] = useState<FeedbackKind>(isFeedbackKind(params.kind) ? params.kind : 'idea');
  const [dish, setDish] = useState(typeof params.dish === 'string' ? params.dish.slice(0, FEEDBACK_DISH_MAX) : '');
  const [body, setBody] = useState('');
  const [showEmpty, setShowEmpty] = useState(false);
  const [sentRef, setSentRef] = useState<string | null>(null);
  const bodyRef = useRef<ComponentRef<typeof TextInput>>(null);

  const entries: FaqEntry[] = FAQ_IDS.map((id) => ({ id, q: t(`faq.${id}.q`), a: t(`faq.${id}.a`) }));
  const results = searchFaq(entries, query);
  const searching = query.trim().length > 0;
  // One or two hits open by themselves; a tap still closes them (toggle flips the default).
  const autoOpen = searching && results.length <= 2;

  const platformName = t(`platforms.${info.platform}`);
  const kindName = t(`feedback.kinds.${kind}`);
  const error = send.error ? classifyFeedbackError(send.error) : null;

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const startFeedback = (next: FeedbackKind) => {
    setKind(next);
    setSentRef(null);
    send.reset();
    // After the "sent" card is replaced by the form.
    requestAnimationFrame(() => bodyRef.current?.focus());
  };

  const onSend = () => {
    if (!body.trim()) {
      setShowEmpty(true);
      haptics.warning();
      bodyRef.current?.focus();
      return;
    }
    send.mutate(
      { kind, body, dishName: kind === 'ai_wrong' ? dish : '' },
      {
        onSuccess: ({ ref }) => {
          haptics.success();
          setSentRef(ref);
          setBody('');
          setDish('');
          setShowEmpty(false);
        },
        onError: () => haptics.error(),
      },
    );
  };

  /** The message as plain text, for copy / share / email (no account id, no health data). */
  const shareText = () =>
    [
      t('feedback.shareText', { kind: kindName }),
      kind === 'ai_wrong' && dish.trim() ? t('feedback.shareDish', { dish: dish.trim() }) : null,
      body.trim(),
      '—',
      t('feedback.shareFooter', { version: info.version, platform: platformName }),
    ]
      .filter(Boolean)
      .join('\n');

  const onCopy = async () => {
    const ok = await copyText(shareText());
    await dialog.notify({ title: ok ? t('feedback.copied') : t('feedback.copyFailed') });
  };
  const onShare = async () => {
    try {
      await Share.share({ message: shareText() });
    } catch {
      // Dismissed or unsupported – the text is still in the form.
    }
  };
  const onEmail = () => {
    if (!SUPPORT_EMAIL) return;
    const subject = encodeURIComponent(t('feedback.subject', { kind: kindName }));
    void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${encodeURIComponent(shareText())}`);
  };
  const openLegal = (doc: LegalDoc) => {
    const url = LEGAL_URLS[doc];
    if (url) void WebBrowser.openBrowserAsync(url);
  };

  const fallbackActions = (
    <View style={styles.actions}>
      {canCopyText ? (
        <Button title={t('feedback.copy')} variant="gray" size="medium" symbol="doc.on.doc" onPress={() => void onCopy()} />
      ) : (
        <Button
          title={t('feedback.share')}
          variant="gray"
          size="medium"
          symbol="square.and.arrow.up"
          onPress={() => void onShare()}
        />
      )}
      {SUPPORT_EMAIL ? (
        <Button title={t('feedback.email')} variant="gray" size="medium" symbol="envelope.fill" onPress={onEmail} />
      ) : null}
    </View>
  );

  return (
    <>
      <BackHeader />
      <Screen
        title={t('title')}
        scrollProps={{ keyboardShouldPersistTaps: 'handled', automaticallyAdjustKeyboardInsets: true }}>
        <TextField
          value={query}
          onChangeText={(v) => {
            setQuery(v);
            setOpen(new Set());
          }}
          placeholder={t('search.placeholder')}
          accessibilityLabel={t('search.label')}
          returnKeyType="search"
          clearButtonMode="while-editing"
          autoCorrect={false}
          inputMode="search"
        />

        <View style={styles.block}>
          <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.caption}>
            {searching ? t('faqResults', { count: results.length }) : t('faqTitle')}
          </Text>
          {results.length > 0 ? (
            <View style={[styles.faq, { backgroundColor: colors.surface }]}>
              {results.map((entry, i) => (
                <FaqItem
                  key={entry.id}
                  entry={entry}
                  first={i === 0}
                  expanded={autoOpen !== open.has(entry.id)}
                  onToggle={() => toggle(entry.id)}
                  expandHint={t('expandA11y')}
                  collapseHint={t('collapseA11y')}
                />
              ))}
            </View>
          ) : (
            <Card padding={spacing.md} style={styles.block}>
              <Text variant="subheadline" color="secondary" accessibilityLiveRegion="polite">
                {t('noResults')}
              </Text>
              <Button
                title={t('feedback.title')}
                variant="tinted"
                size="medium"
                onPress={() => {
                  if (!body) setBody(query.trim().slice(0, FEEDBACK_BODY_MAX));
                  startFeedback('idea');
                }}
              />
            </Card>
          )}
        </View>

        <GroupedList>
          <ListRow
            title={t('feedback.reportBug')}
            subtitle={t('feedback.reportBugSub')}
            icon="ladybug.fill"
            iconColor={colors.icon.red}
            onPress={() => startFeedback('bug')}
          />
        </GroupedList>

        <View style={styles.block}>
          <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.caption}>
            {t('feedback.title')}
          </Text>
          {sentRef ? (
            // Replaces the form once the message is sent: fade in instead of popping.
            <FadeIn>
              <Card style={styles.block}>
                <View style={styles.sentRow} accessibilityLiveRegion="polite">
                  <SymbolIcon name="checkmark.circle.fill" size={28} color={colors.success} />
                  <View style={styles.flex}>
                    <Text variant="headline">{t('feedback.sentTitle')}</Text>
                    <Text variant="subheadline" color="secondary">
                      {t('feedback.sentBody', { ref: sentRef })}
                    </Text>
                  </View>
                </View>
                <Button title={t('feedback.again')} variant="tinted" onPress={() => startFeedback(kind)} />
              </Card>
            </FadeIn>
          ) : (
            <Card style={styles.form}>
              <View accessibilityLabel={t('feedback.kindLabel')} style={styles.block}>
                <Text variant="footnote" color="secondary">
                  {t('feedback.kindLabel')}
                </Text>
                <View style={styles.chips}>
                  {FEEDBACK_KINDS.map((k) => (
                    <Chip
                      key={k}
                      label={t(`feedback.kinds.${k}`)}
                      selected={kind === k}
                      onPress={() => {
                        setKind(k);
                        send.reset();
                      }}
                    />
                  ))}
                </View>
              </View>

              {kind === 'ai_wrong' ? (
                <TextField
                  label={t('feedback.dish')}
                  value={dish}
                  onChangeText={setDish}
                  placeholder={t('feedback.dishPlaceholder')}
                  maxLength={FEEDBACK_DISH_MAX}
                  style={{ backgroundColor: colors.fill }}
                />
              ) : null}

              <View style={styles.block}>
                <TextField
                  ref={bodyRef}
                  label={t('feedback.body')}
                  value={body}
                  onChangeText={(v) => {
                    setBody(v);
                    if (v.trim()) setShowEmpty(false);
                  }}
                  placeholder={t(`feedback.hints.${kind}`)}
                  multiline
                  maxLength={FEEDBACK_BODY_MAX}
                  textAlignVertical="top"
                  error={showEmpty}
                  message={showEmpty ? t('feedback.empty') : undefined}
                  accessibilityHint={t(`feedback.hints.${kind}`)}
                  style={[styles.textarea, { backgroundColor: colors.fill }]}
                />
                <Text
                  variant="caption"
                  color="secondary"
                  align="right"
                  accessibilityLabel={t('feedback.counterA11y', { count: body.length, max: FEEDBACK_BODY_MAX })}>
                  {t('feedback.counter', { count: body.length, max: FEEDBACK_BODY_MAX })}
                </Text>
              </View>

              <Text variant="footnote" color="secondary">
                {t('feedback.attached', {
                  version: info.version,
                  platform: platformName,
                  language: t(`languages.${language}`),
                })}
              </Text>

              {error ? (
                <View accessibilityLiveRegion="polite">
                  <Note tone="warning" text={t(`feedback.errors.${error}`)} />
                </View>
              ) : null}

              {user ? (
                <Button
                  title={error === 'network' || error === 'unknown' ? t('feedback.retry') : t('feedback.send')}
                  symbol={error === 'network' || error === 'unknown' ? 'arrow.clockwise' : undefined}
                  block
                  loading={send.isPending}
                  disabled={send.isPending || error === 'unavailable' || error === 'rate_limited'}
                  onPress={onSend}
                />
              ) : (
                <Note text={t('feedback.signIn')} icon="lock.fill" />
              )}
              {!user || error === 'unavailable' || error === 'network' || error === 'unknown' || error === 'not_signed_in'
                ? body.trim()
                  ? fallbackActions
                  : null
                : null}
            </Card>
          )}
        </View>

        <GroupedList header={t('about.title')}>
          <ListRow
            title={t('about.version', { version: info.version, platform: platformName })}
            value={info.build ? t('about.build', { build: info.build }) : undefined}
            icon="info.circle"
            iconColor={colors.icon.gray}
          />
        </GroupedList>

        <GroupedList header={t('legal.title')}>
          {LEGAL_DOCS.map((doc) => (
            <ListRow
              key={doc}
              title={t(`legal.${doc}`)}
              icon={LEGAL_ICONS[doc]}
              iconColor={colors.icon.blue}
              value={LEGAL_URLS[doc] ? undefined : t('legal.drafting')}
              onPress={LEGAL_URLS[doc] ? () => openLegal(doc) : undefined}
              accessibilityHint={LEGAL_URLS[doc] ? t('legal.openHint') : undefined}
            />
          ))}
        </GroupedList>

        <Text variant="footnote" color="secondary" align="center">
          {t('disclaimer')}
        </Text>
      </Screen>
    </>
  );
}

/** One FAQ row: the question is a button that shows / hides its answer (aria-expanded). */
function FaqItem({
  entry,
  first,
  expanded,
  onToggle,
  expandHint,
  collapseHint,
}: {
  entry: FaqEntry;
  first: boolean;
  expanded: boolean;
  onToggle: () => void;
  expandHint: string;
  collapseHint: string;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <View style={first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={expanded}
        accessibilityHint={expanded ? collapseHint : expandHint}
        onPress={() => {
          haptics.selection();
          onToggle();
        }}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [styles.question, { backgroundColor: pressed ? colors.fill : 'transparent' }, ring.style]}>
        <Text variant="body" weight="600" style={styles.flex}>
          {entry.q}
        </Text>
        <SymbolIcon name={expanded ? 'chevron.up' : 'chevron.down'} size={13} color="tertiary" weight="semibold" />
      </Pressable>
      {expanded ? (
        <Text variant="subheadline" color="secondary" style={styles.answer}>
          {entry.a}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.xs },
  faq: { borderRadius: radii.group, overflow: 'hidden' },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 52,
  },
  answer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  form: { gap: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  textarea: { minHeight: 132 },
  sentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
