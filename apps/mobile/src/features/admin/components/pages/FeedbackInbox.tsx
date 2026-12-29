import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, Button, Chip, SegmentedControl, SkeletonRows, Text, TextField, spacing, useTheme } from '@/ui';

import { adminErrorKey } from '../../api';
import {
  FEEDBACK_NOTE_MAX,
  FEEDBACK_STATUSES,
  useAdminFeedback,
  useUpdateFeedback,
  type AdminFeedback,
  type FeedbackFilter,
  type FeedbackKindFilter,
  type FeedbackStatus,
} from '../../insights';
import { feedbackCount, isDraftDirty, type FeedbackDraft } from '../../people';
import { Notice, Pill, useAdminFormat, type PillTone } from '../common';
import { AdminDataPage, DataTable, useAdminPageOpen } from '../data';
import { useAdminWide } from '../frame';
import { WideCard, WideColumns } from '../wide';

const FILTERS: readonly FeedbackFilter[] = ['open', 'new', 'in_progress', 'done', 'all'];
const KINDS: readonly FeedbackKindFilter[] = [null, 'idea', 'bug', 'ai_wrong'];
const STATUS_TONE: Record<FeedbackStatus, PillTone> = { new: 'warning', in_progress: 'accent', done: 'neutral' };
const KIND_TONE: Record<AdminFeedback['kind'], PillTone> = { idea: 'neutral', bug: 'danger', ai_wrong: 'warning' };

/**
 * Filter of the admin lists. A segmented control on a wide window; on a phone the labels would be
 * cut, so the same choices are wrapping chips. Both are at least 44 pt high.
 */
export function FilterBar<T extends string>({
  label,
  options,
  value,
  onChange,
  chips,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Chips on every width. */
  chips?: boolean;
}) {
  const wide = useAdminWide();
  if (wide && !chips) {
    return (
      <SegmentedControl
        accessibilityLabel={label}
        segmentHeight={44}
        style={styles.segments}
        options={options}
        value={value}
        onChange={onChange}
      />
    );
  }
  return (
    <View accessibilityLabel={label} style={styles.chips}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} selected={o.value === value} onPress={() => onChange(o.value)} style={styles.chip} />
      ))}
    </View>
  );
}

/** Feedback inbox (ADM-16): list, and the message with its status and internal note. */
export function FeedbackInbox() {
  const { t } = useTranslation(['adminPeople', 'adminStats', 'admin']);
  const fmt = useAdminFormat();
  const wide = useAdminWide();
  const open = useAdminPageOpen('feedback');
  const [filter, setFilter] = useState<FeedbackFilter>('open');
  const [kind, setKind] = useState<FeedbackKindFilter>(null);
  // A copy of the picked message: saving can move it out of the filtered list.
  const [picked, setPicked] = useState<AdminFeedback | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Unsaved edits per message, kept while the page is open.
  const [drafts, setDrafts] = useState<Record<string, FeedbackDraft>>({});
  const q = useAdminFeedback(filter, kind, open);
  const save = useUpdateFeedback();

  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const counts = q.data?.pages[0]?.counts;
  const selected = picked ? (rows.find((r) => r.id === picked.id) ?? picked) : null;

  const pick = (item: AdminFeedback) => {
    setPicked(item);
    setSheetOpen(true);
  };

  // The server always writes the note, so it goes along even when only the status changed.
  const submit = (item: AdminFeedback, draft: FeedbackDraft) => {
    save.mutateAsync({ id: item.id, status: draft.status, note: draft.note }).then(
      (saved) => {
        setPicked((current) => (current?.id === saved.id ? saved : current));
        // Keep what was typed while the request was running.
        setDrafts((all) => {
          if (all[item.id] && all[item.id] !== draft) return all;
          const rest = { ...all };
          delete rest[item.id];
          return rest;
        });
      },
      () => undefined, // shown above the button through `save.error`
    );
  };

  const kindPill = (item: AdminFeedback) => <Pill tone={KIND_TONE[item.kind]} label={t(`feedback.kinds.${item.kind}`)} />;
  const statusPill = (item: AdminFeedback) => (
    <Pill tone={STATUS_TONE[item.status]} label={t(`feedback.filters.${item.status}`)} />
  );
  const meta = (item: AdminFeedback) => `${fmt.dateTime(item.created_at)} · ${item.user_code}`;

  let detail: React.ReactNode = null;
  if (selected) {
    const draft = drafts[selected.id] ?? { status: selected.status, note: selected.note ?? '' };
    const mine = save.variables?.id === selected.id;
    detail = (
      <FeedbackDetail
        item={selected}
        draft={draft}
        onChange={(next) => setDrafts((all) => ({ ...all, [selected.id]: next }))}
        onSave={() => submit(selected, draft)}
        saving={mine && save.isPending}
        saved={mine && save.isSuccess}
        error={mine && save.isError ? t(`admin:${adminErrorKey(save.error)}`) : null}
      />
    );
  }

  const list = q.isPlaceholderData ? (
    <SkeletonRows rows={5} subtitle />
  ) : (
    <DataTable
      title={t('feedback.listTitle')}
      rows={rows}
      rowKey={(r) => r.id}
      columns={[
        {
          key: 'message',
          label: t('feedback.message'),
          flex: 1,
          render: (r) => (
            <View style={styles.cell}>
              {kindPill(r)}
              <Text variant="subheadline" numberOfLines={2}>
                {r.body}
              </Text>
              <Text variant="caption" color="secondary">
                {meta(r)}
              </Text>
            </View>
          ),
        },
        { key: 'status', label: t('feedback.status'), width: 120, render: statusPill },
      ]}
      phone={(r) => ({
        title: r.body,
        subtitle: meta(r),
        trailing: (
          <View style={styles.pills}>
            {kindPill(r)}
            {statusPill(r)}
          </View>
        ),
      })}
      empty={t('feedback.empty')}
      onPressRow={pick}
      selectedKey={selected?.id}
      more={{ hasMore: q.hasNextPage, loading: q.isFetchingNextPage, onPress: () => void q.fetchNextPage() }}
    />
  );

  return (
    <AdminDataPage
      page="feedback"
      group={t('adminStats:groups.people')}
      title={t('adminStats:pages.feedback')}
      query={q}
      controls={
        <View style={styles.controls}>
          <FilterBar
            label={t('feedback.statusFilter')}
            value={filter}
            onChange={setFilter}
            options={FILTERS.map((f) => ({
              value: f,
              label: counts
                ? `${t(`feedback.filters.${f}`)} (${fmt.number(feedbackCount(f, counts))})`
                : t(`feedback.filters.${f}`),
            }))}
          />
          <FilterBar
            chips
            label={t('feedback.kindFilter')}
            value={kind ?? 'any'}
            onChange={(v) => setKind(v === 'any' ? null : v)}
            options={KINDS.map((k) => ({
              value: k ?? ('any' as const),
              label: k ? t(`feedback.kinds.${k}`) : t('feedback.allKinds'),
            }))}
          />
        </View>
      }>
      {() =>
        wide ? (
          <WideColumns
            left={list}
            right={
              <WideCard title={t('feedback.detailTitle')}>
                <View style={styles.cardBody}>
                  {detail ?? (
                    <Text variant="subheadline" color="secondary">
                      {t('feedback.pick')}
                    </Text>
                  )}
                </View>
              </WideCard>
            }
          />
        ) : (
          <>
            {list}
            <BottomSheet visible={sheetOpen && !!selected} onClose={() => setSheetOpen(false)} title={t('feedback.detailTitle')}>
              {detail}
            </BottomSheet>
          </>
        )
      }
    </AdminDataPage>
  );
}

function FeedbackDetail({
  item,
  draft,
  onChange,
  onSave,
  saving,
  saved,
  error,
}: {
  item: AdminFeedback;
  draft: FeedbackDraft;
  onChange: (draft: FeedbackDraft) => void;
  onSave: () => void;
  saving: boolean;
  saved: boolean;
  error: string | null;
}) {
  const { t } = useTranslation(['adminPeople', 'adminStats']);
  const { colors } = useTheme();
  const fmt = useAdminFormat();
  const dirty = isDraftDirty(draft, item);
  const noData = t('adminStats:page.noData');
  const facts: [string, string][] = [
    [t('feedback.kind'), t(`feedback.kinds.${item.kind}`)],
    ...(item.dish_name ? [[t('feedback.dish'), item.dish_name] as [string, string]] : []),
    [t('feedback.build'), `${item.app_version} · ${item.platform} · ${item.locale ?? noData}`],
    [t('feedback.sentAt'), fmt.dateTime(item.created_at)],
    [t('feedback.sender'), `${item.user_code} · ${item.email_masked ?? noData}`],
    ...(item.handled_at
      ? [
          [
            t('feedback.handled'),
            t('feedback.handledValue', { name: item.handled_by ?? noData, time: fmt.dateTime(item.handled_at) }),
          ] as [string, string],
        ]
      : []),
  ];
  return (
    <View style={styles.detail}>
      <Text variant="body" selectable>
        {item.body}
      </Text>
      <View style={[styles.facts, { borderTopColor: colors.separator }]}>
        {facts.map(([label, value]) => (
          <View key={label}>
            <Text variant="caption" color="secondary">
              {label}
            </Text>
            <Text variant="footnote" selectable>
              {value}
            </Text>
          </View>
        ))}
      </View>
      <SegmentedControl
        accessibilityLabel={t('feedback.status')}
        segmentHeight={44}
        options={FEEDBACK_STATUSES.map((s) => ({ value: s, label: t(`feedback.filters.${s}`) }))}
        value={draft.status}
        onChange={(status) => onChange({ ...draft, status })}
      />
      <TextField
        label={t('feedback.note')}
        message={t('feedback.noteCounter', { used: draft.note.length, max: FEEDBACK_NOTE_MAX })}
        value={draft.note}
        onChangeText={(note) => onChange({ ...draft, note })}
        maxLength={FEEDBACK_NOTE_MAX}
        multiline
        textAlignVertical="top"
        style={styles.note}
      />
      {error ? <Notice tone="danger" title={t('feedback.saveError')} text={error} /> : null}
      <Button title={t('feedback.save')} size="medium" block loading={saving} disabled={!dirty} onPress={onSave} />
      {saved && !dirty ? (
        <Text variant="footnote" color="secondary" align="center" role="status">
          {t('feedback.saved')}
        </Text>
      ) : null}
      <Text variant="footnote" color="secondary">
        {t('feedback.noReply')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  segments: { width: '100%', maxWidth: 720 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 44 },
  controls: { gap: spacing.md },
  cell: { gap: 4 },
  pills: { alignItems: 'flex-end', gap: 4 },
  cardBody: { padding: spacing.lg },
  detail: { gap: spacing.lg },
  facts: { gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  note: { width: '100%', minHeight: 104 },
});
