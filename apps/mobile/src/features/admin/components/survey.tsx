import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { pickText, type Lang, type ResolvedQuestion } from '@/features/appConfig/survey';
import { ThemedSwitch } from '@/features/appearance/components';
import { MIN_TOUCH, ProgressBar, SymbolIcon, Text, haptics, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import type { SurveyIssue, SurveyRow } from '../surveyEditor';
import { Pill } from './common';
import { TableHead, cellSize, type Column } from './wide';

type AdminT = TFunction<['admin', 'common']>;

/** "Một lựa chọn", "Nhiều lựa chọn, tối đa 3", "Số (cm, kg)"… */
export function kindLabel(t: AdminT, q: Pick<SurveyRow, 'kind' | 'maxPick'>): string {
  switch (q.kind) {
    case 'single':
      return t('admin:survey.kinds.single');
    case 'multi':
      return t('admin:survey.kinds.multi', { max: q.maxPick ?? 3 });
    case 'about':
      return t('admin:survey.kinds.about');
    case 'size':
      return t('admin:survey.kinds.size');
    case 'number':
      return t('admin:survey.kinds.number');
    case 'training':
      return t('admin:survey.kinds.training');
    case 'coach':
      return t('admin:survey.kinds.coach');
  }
}

export function showWhenLabel(t: AdminT, q: Pick<SurveyRow, 'showWhen'>): string {
  switch (q.showWhen) {
    case 'notMaintain':
      return t('admin:survey.showWhen.notMaintain');
    case 'focusMind':
      return t('admin:survey.showWhen.focusMind');
    default:
      return t('admin:survey.showWhen.always');
  }
}

export function issueText(t: AdminT, issue: SurveyIssue, title: string): string {
  return t(`admin:survey.issues.${issue.kind}`, { title });
}

/** Small square icon button (44 pt) for reorder / remove controls. */
export function IconButton({
  symbol,
  label,
  onPress,
  disabled,
  destructive,
}: {
  symbol: SFSymbol;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={2}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: pressed ? colors.surfaceNested : colors.fill, opacity: disabled ? 0.35 : 1 },
      ]}>
      <SymbolIcon name={symbol} size={15} color={destructive ? 'destructive' : 'label'} weight="semibold" />
    </Pressable>
  );
}

/**
 * One question in the list (A23 table row): number among the enabled questions, title, key ·
 * kind · "Hiện khi", lock / custom / problem pills; switch, or up/down in reorder mode.
 */
export function QuestionRow({
  row,
  issue,
  reorder,
  onOpen,
  onToggle,
  onMove,
}: {
  row: SurveyRow;
  issue: string | null;
  reorder: boolean;
  onOpen: () => void;
  onToggle: (enabled: boolean) => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const { t } = useTranslation(['admin', 'common']);
  const { colors } = useTheme();
  const number = row.n != null ? String(row.n) : '–';
  const title = row.title || t('admin:survey.untitled');
  const meta = [row.key, kindLabel(t, row), showWhenLabel(t, row)].join(' · ');
  return (
    <View style={[styles.row, { opacity: row.n == null && !reorder ? 0.7 : 1 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('admin:survey.editA11y', { n: number, title })}
        accessibilityHint={meta}
        onPress={onOpen}
        style={({ pressed }) => [styles.rowMain, pressed ? { backgroundColor: colors.surfaceNested } : null]}>
        <View style={[styles.number, { backgroundColor: row.n != null ? colors.tintSoft : colors.fill }]}>
          <Text variant="footnote" weight="700" color={row.n != null ? 'tint' : 'secondary'}>
            {number}
          </Text>
        </View>
        <View style={styles.rowText}>
          <Text variant="body" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="footnote" color="secondary" numberOfLines={2}>
            {meta}
          </Text>
          {row.locked || !row.builtIn || issue || row.n == null ? (
            <View style={styles.pills}>
              {row.locked ? <Pill symbol="lock.fill" label={t('admin:survey.locked')} /> : null}
              {!row.builtIn ? <Pill tone="accent" label={t('admin:survey.custom')} /> : null}
              {row.n == null ? <Pill label={t('admin:survey.off')} /> : null}
              {issue ? <Pill tone="danger" symbol="exclamationmark.circle" label={issue} /> : null}
            </View>
          ) : null}
        </View>
        {reorder ? null : <SymbolIcon name="chevron.right" size={13} color="tertiary" weight="semibold" />}
      </Pressable>
      <View style={styles.rowControls}>
        {reorder ? (
          <>
            <IconButton
              symbol="chevron.up"
              label={t('admin:survey.moveUp', { title })}
              disabled={!row.canMoveUp}
              onPress={() => onMove(-1)}
            />
            <IconButton
              symbol="chevron.down"
              label={t('admin:survey.moveDown', { title })}
              disabled={!row.canMoveDown}
              onPress={() => onMove(1)}
            />
          </>
        ) : (
          <ThemedSwitch
            value={row.enabled}
            disabled={row.locked}
            accessibilityLabel={row.locked ? t('admin:survey.lockedToggle', { title }) : t('admin:survey.toggle', { title })}
            onValueChange={onToggle}
          />
        )}
      </View>
    </View>
  );
}

/**
 * Wide layout (A23 table): #, question (key · kind, pills), section, "show when", switch – or
 * up/down in reorder mode. A click selects the question for the editor next to the table.
 * `compact` (narrower columns) moves section and "show when" under the title.
 */
export function QuestionTable({
  rows,
  selectedKey,
  reorder,
  compact,
  sectionOf,
  issueOf,
  onSelect,
  onToggle,
  onMove,
}: {
  rows: SurveyRow[];
  selectedKey: string | null;
  reorder: boolean;
  compact: boolean;
  sectionOf: (row: SurveyRow) => string;
  issueOf: (row: SurveyRow) => string | null;
  onSelect: (key: string) => void;
  onToggle: (key: string, enabled: boolean) => void;
  onMove: (key: string, dir: -1 | 1) => void;
}) {
  const { t } = useTranslation(['admin', 'common']);
  const columns: Column[] = [
    { label: '#', width: 44 },
    { label: t('admin:survey.questions'), flex: 1 },
    ...(compact
      ? []
      : [
          { label: t('admin:question.section'), width: 104 },
          { label: t('admin:question.showWhen'), width: 156 },
        ]),
    { label: reorder ? t('admin:wide.order') : t('admin:wide.on'), width: reorder ? 104 : 76 },
  ];
  return (
    <View role="table">
      <TableHead columns={columns} />
      {rows.map((row) => (
        <QuestionTableRow
          key={row.key}
          row={row}
          columns={columns}
          compact={compact}
          reorder={reorder}
          selected={row.key === selectedKey}
          section={sectionOf(row)}
          issue={issueOf(row)}
          onSelect={() => onSelect(row.key)}
          onToggle={(enabled) => onToggle(row.key, enabled)}
          onMove={(dir) => onMove(row.key, dir)}
        />
      ))}
    </View>
  );
}

function QuestionTableRow({
  row,
  columns,
  compact,
  reorder,
  selected,
  section,
  issue,
  onSelect,
  onToggle,
  onMove,
}: {
  row: SurveyRow;
  columns: Column[];
  compact: boolean;
  reorder: boolean;
  selected: boolean;
  section: string;
  issue: string | null;
  onSelect: () => void;
  onToggle: (enabled: boolean) => void;
  onMove: (dir: -1 | 1) => void;
}) {
  const { t } = useTranslation(['admin', 'common']);
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const number = row.n != null ? String(row.n) : '–';
  const title = row.title || t('admin:survey.untitled');
  const meta = compact
    ? [row.key, kindLabel(t, row), section, showWhenLabel(t, row)].join(' · ')
    : [row.key, kindLabel(t, row)].join(' · ');
  const last = columns[columns.length - 1]!;
  const background = selected ? colors.tintSoft : hovered ? colors.fill : 'transparent';
  return (
    <View
      role="row"
      style={[tableStyles.row, { borderTopColor: colors.separator, backgroundColor: background }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={t('admin:survey.editA11y', { n: number, title })}
        accessibilityHint={meta}
        onPress={onSelect}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        style={[tableStyles.main, { opacity: row.n == null ? 0.6 : 1 }]}>
        <View style={[tableStyles.cell, cellSize(columns[0]!)]}>
          <Text variant="subheadline" weight="600" color={row.n != null ? 'secondary' : 'tertiary'}>
            {number}
          </Text>
        </View>
        <View style={[tableStyles.cell, tableStyles.titleCell, cellSize(columns[1]!)]}>
          <View style={tableStyles.titleLine}>
            <Text variant="subheadline" weight="600" numberOfLines={2} style={tableStyles.shrink}>
              {title}
            </Text>
            {row.locked ? <SymbolIcon name="lock.fill" size={12} color="secondary" /> : null}
          </View>
          <Text variant="caption" color="secondary" numberOfLines={2}>
            {meta}
          </Text>
          {!row.builtIn || issue || row.n == null ? (
            <View style={styles.pills}>
              {!row.builtIn ? <Pill tone="accent" label={t('admin:survey.custom')} /> : null}
              {row.n == null ? <Pill label={t('admin:survey.off')} /> : null}
              {issue ? <Pill tone="danger" symbol="exclamationmark.circle" label={issue} /> : null}
            </View>
          ) : null}
        </View>
        {compact ? null : (
          <>
            <View style={[tableStyles.cell, cellSize(columns[2]!)]}>
              <Text variant="footnote">{section}</Text>
            </View>
            <View style={[tableStyles.cell, cellSize(columns[3]!)]}>
              <Text variant="footnote" color="secondary">
                {showWhenLabel(t, row)}
              </Text>
            </View>
          </>
        )}
      </Pressable>
      <View style={[tableStyles.cell, tableStyles.controls, cellSize(last)]}>
        {reorder ? (
          <>
            <IconButton
              symbol="chevron.up"
              label={t('admin:survey.moveUp', { title })}
              disabled={!row.canMoveUp}
              onPress={() => onMove(-1)}
            />
            <IconButton
              symbol="chevron.down"
              label={t('admin:survey.moveDown', { title })}
              disabled={!row.canMoveDown}
              onPress={() => onMove(1)}
            />
          </>
        ) : (
          <ThemedSwitch
            value={row.enabled}
            disabled={row.locked}
            accessibilityLabel={row.locked ? t('admin:survey.lockedToggle', { title }) : t('admin:survey.toggle', { title })}
            onValueChange={onToggle}
          />
        )}
      </View>
    </View>
  );
}

const tableStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  cell: { paddingHorizontal: spacing.md, paddingVertical: 10 },
  titleCell: { gap: 3 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  shrink: { flexShrink: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});

/**
 * The question as the user will see it in the survey (OnbMap board 88), drawn with the app's
 * current colors: progress, section, title, subtitle, options with their small line, Continue.
 */
export function QuestionPreview({
  question,
  n,
  total,
  lang,
  sectionLabel,
}: {
  question: ResolvedQuestion;
  n: number | null;
  total: number;
  lang: Lang;
  sectionLabel: string;
}) {
  const { t } = useTranslation(['admin', 'common']);
  const { colors } = useTheme();
  const options = question.options.filter((o) => pickText(o.label, lang));
  const noOptions = question.kind === 'about' || question.kind === 'size' || question.kind === 'number';
  const progressText = `${n ?? '–'}/${total}`;
  return (
    <View
      accessible
      accessibilityLabel={t('admin:question.previewA11y', { title: pickText(question.title, lang) })}
      style={[styles.preview, { backgroundColor: colors.background, borderColor: colors.separator }]}>
      <View style={styles.previewTop}>
        <ProgressBar progress={n && total ? n / total : 0} style={styles.flex} />
        <Text variant="caption" color="secondary">
          {progressText}
        </Text>
      </View>
      <Text variant="caption" color="tint" weight="600">
        {sectionLabel}
      </Text>
      <Text variant="title">{pickText(question.title, lang) || t('admin:survey.untitled')}</Text>
      {pickText(question.subtitle, lang) ? (
        <Text variant="subheadline" color="secondary">
          {pickText(question.subtitle, lang)}
        </Text>
      ) : null}
      {noOptions ? (
        <View style={[styles.previewOption, { backgroundColor: colors.surface }]}>
          <Text variant="subheadline" color="secondary">
            {t(`admin:question.previewInput.${question.kind as 'about' | 'size' | 'number'}`)}
          </Text>
        </View>
      ) : options.length === 0 ? (
        <Text variant="footnote" color="secondary">
          {t('admin:question.previewNoOptions')}
        </Text>
      ) : (
        options.map((o, i) => (
          <View
            key={o.key}
            style={[
              styles.previewOption,
              i === 0
                ? { backgroundColor: colors.tintSoft, borderColor: colors.tint, borderWidth: 2 }
                : { backgroundColor: colors.surface },
            ]}>
            <Text variant="body" weight="600">
              {pickText(o.label, lang)}
            </Text>
            {pickText(o.hint, lang) ? (
              <Text variant="footnote" color="secondary">
                {pickText(o.hint, lang)}
              </Text>
            ) : null}
          </View>
        ))
      )}
      {question.kind === 'multi' || question.kind === 'training' ? (
        <Text variant="footnote" color="secondary">
          {t('admin:question.previewMaxPick', { max: question.maxPick ?? 3 })}
        </Text>
      ) : null}
      <View style={[styles.previewButton, { backgroundColor: colors.tint }]}>
        <Text variant="headline" color="onTint">
          {t('common:actions.continue')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  iconButton: {
    width: 40,
    height: MIN_TOUCH,
    borderRadius: radii.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.lg },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.md,
    minHeight: 60,
  },
  number: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  rowControls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  preview: { borderRadius: radii.group, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.md },
  previewTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  previewOption: { borderRadius: radii.inner, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: 2 },
  previewButton: { height: 50, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
});
